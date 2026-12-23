// The plastic soldier: a modern rifleman, sculpted in real metres, facing -z.
#include "sdf.h"
enum { CLOTH, GEAR, HARD, SKIN, RUBBER, LENS, METAL, KNIT };
enum { PEL, SPI, CHE, HEA, THL, SHL, FTL, UAL, FAL, HAL, THR, SHR, FTR, UAR, FAR, HAR, HEL, NP };
#define AD V(.61983f, -.78478f, 0)
#define SHO V(.205f, 1.445f, 0)
#define OUTW V(.78478f, .61983f, 0)
#define ELB V(.37545f, 1.22919f, 0)
#define WRI V(.52731f, 1.03691f, 0)
IN v3 at(v3 o, float a, float u, float f) { return add(add(add(o, mul(AD, a)), mul(OUTW, u)), V(0, 0, -f)); } // along the arm, outward, forward
// webbing: rows of tape with stitched gaps. u across, v up, in metres
IN float molle(float u, float v) { float a = fabsf(fmodf(v + 9.f, .036f) - .018f), t = 1 - st(.0115f, .0135f, a), s = fabsf(fmodf(u + 9.019f, .038f) - .019f); return .0024f*t*(1 - .62f*(1 - st(.0012f, .0042f, s))); }
// folds that gather round a joint: t along the limb, a round it
IN float folds(float t, float a, float c, float w, float f, float amp, float ph) { float k = (t - c)/w; k = expf(-k*k); return amp*k*(ridge(t*f + sinf(a*2 + ph)*1.5f + sinf(a + ph*3)*1.1f + sinf(t*f*.43f + a*3 + ph)*.9f) + .35f*ridge(t*f*1.9f - a + ph*2)); }

static S chest(v3 p) {
  S s = s0(); float ax = fabsf(p.x), sx = p.x < 0 ? -1 : 1; v3 q = V(ax, p.y, p.z);
  // body under the shirt: ribcage, pecs, shoulders, back
  float b = ell(p, V(0, 1.300f, .008f), V(.156f, .180f, .112f)); b = su(b, ell(q, V(.072f, 1.375f, -.058f), V(.082f, .066f, .052f)), .035f); b = su(b, cone(q, V(.050f, 1.492f, .026f), V(.182f, 1.450f, .010f), .047f, .062f), .045f); b = su(b, cone(q, V(.098f, 1.400f, .045f), V(.092f, 1.200f, .030f), .074f, .060f), .05f);
  float ang = atan2f(p.x, -p.z); b -= folds(p.y, ang, 1.42f, .05f, 74, .0045f, 1.1f)*st(.10f, .16f, ax) + .0035f*ridge(p.y*46 + p.x*22 + sinf(p.z*30)*1.2f)*st(.115f, .150f, ax)*st(1.12f, 1.2f, p.y); put(&s, b, 0, CLOTH);
  // plate carrier: front and back plates with cut corners, tape all over, soft edges
  for (int k = 0; k < 2; k++) {
    float zz = k ? .108f : -.112f, dir = k ? 1 : -1, zb = zz - dir*p.x*p.x*1.5f; v3 c = V(p.x, p.y - 1.318f, (p.z - zb)*dir); float hx = .128f - .058f*st(.075f, .150f, c.y), d = bx(c, V(hx, .146f, .020f), .013f);
    float f = c.z > .010f ? molle(p.x, p.y)*st(.128f, .112f, ax + .058f*st(.075f, .150f, c.y))*(1 - st(.095f, .110f, c.y)) : 0; put(&s, d - f, .006f, GEAR);
    float e = bx(V(c.x, c.y, c.z - .0195f), V(hx - .0045f, .1415f, .0012f), .001f); on(&s, mx(e, -bx(V(c.x, c.y, 0), V(hx - .010f, .136f, .1f), .008f)), GEAR); // bound edge
  }
  // cummerbund with side pouches
  float tor = ell(p, V(0, 1.215f, .004f), V(.158f, .26f, .122f)); put(&s, band(tor - .002f - molle(ang*.15f, p.y - .008f), p.y - 1.226f, .062f, .013f, .004f), .005f, GEAR);
  // shoulder straps with pads and a quick release
  { v3 A = V(.088f, 1.445f, -.103f), B = V(.098f, 1.507f, -.030f), C = V(.098f, 1.512f, .040f), D = V(.088f, 1.452f, .108f); float d = mn(cone(q, A, B, .020f, .020f), mn(cone(q, B, C, .020f, .020f), cone(q, C, D, .020f, .020f))); float sh = b - .0165f; d = si(d - .010f, sh, .006f); d = mx(d, fabsf(ax - .094f) - .027f); put(&s, d, .004f, GEAR); on(&s, mx(b - .022f, mx(fabsf(ax - .096f) - .017f, fabsf(p.z - .004f) - .034f)), CLOTH); on(&s, box(rx(sub(q, V(.089f, 1.462f, -.103f)), .55f), V(0, 0, 0), V(.016f, .013f, .0055f), .003f), METAL); }
  // three magazines across the front, an admin pouch above
  for (int i = -1; i <= 1; i++) { v3 c = sub(p, V(i*.0745f, 1.232f, -.1555f + fabsf((float)i)*.0095f)); c = ry(c, -i*.17f); float d = bx(c, V(.0335f, .060f, .0165f), .006f); d -= .0014f*st(.004f, .0f, fabsf(fabsf(c.x) - .014f))*st(0, -.01f, c.z); put(&s, d, .003f, GEAR); on(&s, bx(sub(c, V(0, .066f, .001f)), V(.0268f, .030f, .0118f), .004f), METAL); on(&s, bx(sub(c, V(0, .0975f, .001f)), V(.0225f, .004f, .0095f), .002f), METAL); on(&s, bx(sub(c, V(0, .045f, -.0168f)), V(.0350f, .0042f, .0016f), .001f), RUBBER); on(&s, cone(c, V(0, .092f, -.013f), V(0, .045f, -.0185f), .0022f, .0022f), RUBBER); }
  { v3 c = sub(p, V(.012f, 1.382f, -.139f)); float d = bx(c, V(.062f, .034f, .0110f), .005f); d = ss(d, fabsf(bx(sub(c, V(0, .010f, -.011f)), V(.058f, .0008f, .002f), .0005f)), .001f); put(&s, d, .003f, GEAR); on(&s, bx(sub(c, V(.020f, -.008f, -.0115f)), V(.031f, .0145f, .0016f), .001f), KNIT); }
  { v3 c = sub(p, V(-.146f, 1.262f, -.066f)); c = ry(c, .85f); put(&s, bx(c, V(.027f, .070f, .017f), .006f), .003f, GEAR); on(&s, bx(sub(c, V(0, .078f, 0)), V(.022f, .016f, .013f), .004f), METAL); on(&s, tube(p, V(-.150f, 1.352f, -.058f), V(-.150f, 1.366f, -.058f), .0075f, .002f), METAL); on(&s, cone(p, V(-.150f, 1.352f, -.058f), V(-.158f, 1.585f, .012f), .0042f, .0026f), RUBBER); on(&s, cone(p, V(-.128f, 1.350f, -.076f), V(-.100f, 1.420f, -.116f), .0026f, .0026f), RUBBER); on(&s, tube(p, V(-.098f, 1.418f, -.121f), V(-.098f, 1.418f, -.133f), .0125f, .003f), METAL); } // radio, aerial and its button
  { v3 c = sub(p, V(.146f, 1.240f, -.066f)); c = ry(c, -.85f); put(&s, bx(c, V(.025f, .044f, .018f), .007f), .003f, GEAR); on(&s, bx(sub(c, V(0, .034f, -.010f)), V(.0275f, .018f, .0105f), .004f), GEAR); }
  // small assault pack
  { v3 c = sub(p, V(0, 1.305f, .188f)); float d = bx(c, V(.116f, .162f, .058f), .036f); d -= .0040f*ridge(c.y*38 + c.x*14)*st(.06f, .0f, fabsf(c.z))*.8f; put(&s, d, .010f, GEAR); float f = bx(sub(c, V(0, -.050f, .064f)), V(.088f, .078f, .022f), .016f); put(&s, f - molle(p.x, p.y)*st(.010f, .018f, c.z - .064f)*st(.078f, .066f, fabsf(p.x)), .006f, GEAR); on(&s, bx(sub(c, V(0, .092f, .056f)), V(.074f, .034f, .013f), .008f), GEAR);
    for (int i = 0; i < 2; i++) on(&s, band(d, c.y - (i ? .060f : -.030f), .0085f, .0036f, .0012f), GEAR); on(&s, mx(ring(p, V(0, 1.470f, .172f), V(0, 0, 1), .026f, .0052f), 1.462f - p.y), GEAR); on(&s, box(p, V(0, 1.395f, .2585f), V(.036f, .017f, .002f), .001f), KNIT);
    for (int i = -1; i < 2; i += 2) on(&s, box(p, V(i*.055f, 1.365f, .2465f), V(.010f, .008f, .005f), .002f), METAL); }
  // collar of the combat shirt
  { float r = ring(V(p.x, p.y, p.z), V(0, 1.507f, .010f), V(0, 1, -.30f), .064f, .017f); put(&s, r - folds(p.y, ang, 1.507f, .03f, 210, .0015f, .3f), .012f, CLOTH); }
  (void)sx; return s;
}
static S spine(v3 p) { S s = s0(); float a = atan2f(p.x, -p.z), d = ell(p, V(0, 1.115f, .002f), V(.146f, .175f, .108f)); d -= .0052f*ridge(p.y*64 + sinf(a*2 + .5f)*1.6f)*st(1.17f, 1.12f, p.y) + .0020f*ridge(p.y*120 - a*3); put(&s, d, 0, CLOTH); return s; }
static S pelvis(v3 p) {
  S s = s0(); float ax = fabsf(p.x), a = atan2f(p.x, -p.z); v3 q = V(ax, p.y, p.z);
  float d = ell(p, V(0, .965f, .0f), V(.158f, .110f, .114f)); d = su(d, ell(q, V(.076f, .915f, .055f), V(.084f, .086f, .078f)), .045f); d = su(d, cone(q, V(.070f, .930f, -.004f), V(.092f, .860f, .0f), .092f, .094f), .04f); d = su(d, ell(p, V(0, .885f, -.030f), V(.070f, .050f, .070f)), .04f); d -= folds(p.y, a, .885f, .05f, 88, .0052f, .7f) + .003f*ridge(p.x*70 + p.y*50)*st(.93f, .87f, p.y)*st(.02f, -.04f, p.z); put(&s, d, 0, CLOTH);
  float w = ell(p, V(0, 1.02f, .002f), V(.164f, .30f, .122f)); put(&s, band(w - molle(a*.155f, p.y - .004f), p.y - 1.022f, .026f, .012f, .004f), .003f, GEAR); on(&s, box(p, V(0, 1.022f, -.141f), V(.021f, .019f, .007f), .004f), METAL); on(&s, box(p, V(0, 1.022f, -.148f), V(.012f, .008f, .003f), .002f), METAL);
  for (int i = -1; i < 2; i += 2) { v3 c = ry(sub(p, V(i*.098f, 1.008f, -.118f)), -i*.62f); on(&s, bx(c, V(.0205f, .040f, .0150f), .006f), GEAR); on(&s, bx(sub(c, V(0, .037f, 0)), V(.0165f, .017f, .0095f), .004f), METAL); }
  { v3 c = ry(sub(p, V(-.150f, .985f, .062f)), 1.05f); float f = bx(c, V(.056f, .060f, .024f), .016f); on(&s, f - .003f*ridge(c.y*70 + c.x*30), GEAR); on(&s, bx(sub(c, V(0, .034f, -.004f)), V(.058f, .012f, .025f), .006f), GEAR); } // dump pouch
  { v3 c = sub(p, V(.060f, 1.000f, .138f)); on(&s, bx(c, V(.050f, .036f, .024f), .009f), GEAR); on(&s, bx(sub(c, V(0, .004f, .025f)), V(.014f, .014f, .0016f), .001f), KNIT); } // first aid
  { v3 c = ry(sub(p, V(.158f, .985f, .020f)), -1.35f); on(&s, bx(c, V(.026f, .044f, .017f), .009f), GEAR); }
  return s;
}
static S head(v3 p0) {
  S s = s0(); const float f = 1.045f; v3 c0 = V(0, 1.545f, .005f), p = add(mul(sub(p0, c0), 1/f), c0); float ax = fabsf(p.x); v3 q = V(ax, p.y, p.z);
  float d = ell(p, V(0, 1.690f, .008f), V(.074f, .092f, .094f)); d = su(d, ell(p, V(0, 1.628f, -.030f), V(.058f, .062f, .064f)), .030f); d = su(d, cone(q, V(.050f, 1.628f, .004f), V(.018f, 1.588f, -.072f), .015f, .016f), .022f); /* jaw */ d = su(d, ell(p, V(0, 1.586f, -.082f), V(.018f, .014f, .014f)), .014f); /* chin */ d = su(d, ell(q, V(.043f, 1.646f, -.060f), V(.022f, .014f, .022f)), .018f); /* cheekbones */
  d = su(d, cone(q, V(.012f, 1.686f, -.084f), V(.040f, 1.688f, -.070f), .0105f, .0095f), .012f); /* brow */ d = ss(d, ell(q, V(.031f, 1.668f, -.094f), V(.017f, .012f, .016f)), .010f); d = su(d, ell(q, V(.031f, 1.667f, -.0790f), V(.0125f, .0098f, .0110f)), .003f); /* eyes */
  { float n = cone(p, V(0, 1.678f, -.088f), V(0, 1.640f, -.1090f), .0072f, .0098f); n = su(n, ell(q, V(.0100f, 1.6365f, -.0975f), V(.0072f, .0068f, .0088f)), .006f); n = ss(n, ell(q, V(.0062f, 1.6305f, -.1040f), V(.0032f, .0030f, .0048f)), .002f); d = su(d, n, .010f); } /* nose */
  d = ss(d, cone(q, V(.014f, 1.626f, -.0935f), V(.030f, 1.598f, -.0770f), .0020f, .0024f), .009f); /* fold beside the mouth */ d = su(d, ell(p, V(0, 1.6150f, -.0900f), V(.0205f, .0048f, .0085f)), .004f); d = su(d, ell(p, V(0, 1.6040f, -.0885f), V(.0170f, .0055f, .0085f)), .004f); d = ss(d, cone(q, V(0, 1.6098f, -.0985f), V(.0225f, 1.6085f, -.0860f), .0012f, .0010f), .0026f); d = ss(d, ell(p, V(0, 1.5945f, -.0955f), V(.012f, .0030f, .005f)), .006f);
  d = su(d, ell(q, V(.0745f, 1.660f, .012f), V(.010f, .030f, .020f)), .008f); put(&s, d, 0, SKIN);
  // knitted gaiter round the neck, pushed down under the jaw
  { float a = atan2f(p.x, -p.z), n = cone(p, V(0, 1.480f, .016f), V(0, 1.572f, .004f), .062f, .060f); n = su(n, ell(p, V(0, 1.560f, -.022f), V(.054f, .026f, .054f)), .02f); n = mx(n, p.y - 1.588f - .010f*cosf(a) + .010f*sinf(a*3)); n -= .0058f*ridge(p.y*88 + sinf(a*2 + 1)*1.9f + sinf(a)*1.4f) + .0012f*ridge(p.y*170 - a*3); put(&s, n, .004f, KNIT); }
  // ballistic glasses
  { float a = atan2f(ax, -(p.z - .010f)), r = hypotf(p.x/1.0f, (p.z - .010f)*.86f), w = .0165f + .0040f*cosf(a*2) - .0065f*st(.012f, .0f, ax)*st(1.668f, 1.655f, p.y); float l = band(r - .0930f, p.y - 1.669f, w, .0028f, .0012f); l = mx(l, a - 1.12f); on(&s, l, LENS); on(&s, mx(band(r - .0925f, p.y - 1.6845f, .0028f, .0048f, .001f), a - 1.20f), METAL); on(&s, mx(band(r - .0880f, p.y - 1.676f, .0034f, .0040f, .001f), fabsf(a - 1.50f) - .42f), METAL); }
  // ear defenders and a microphone
  on(&s, ell(q, V(.0865f, 1.660f, .014f), V(.0135f, .0385f, .0310f)), RUBBER); { v3 c = sub(q, V(.0980f, 1.661f, .014f)); float r = mx(ell(c, V(0, 0, 0), V(.0165f, .0360f, .0290f)), -c.x - .004f); r = ss(r, fabsf(ell(c, V(0, 0, 0), V(.05f, .0230f, .0175f))) - .0008f, .0012f); on(&s, r, HARD); on(&s, box(q, V(.1120f, 1.664f, .012f), V(.0030f, .0100f, .0060f), .002f), METAL); }
  on(&s, cone(p, V(-.1010f, 1.640f, -.004f), V(-.0700f, 1.6090f, -.0760f), .0024f, .0022f), RUBBER); on(&s, cone(p, V(-.0700f, 1.6090f, -.0760f), V(-.0330f, 1.6050f, -.1030f), .0022f, .0022f), RUBBER); on(&s, ell(p, V(-.0300f, 1.6045f, -.1035f), V(.0085f, .0062f, .0062f)), RUBBER);
  // chin strap
  { float r = mx(d - .0050f, fabsf(p.z + .022f + (1.70f - p.y)*.30f) - .0065f); r = mx(r, p.y - 1.72f); on(&s, r, GEAR); on(&s, mx(ell(p, V(0, 1.583f, -.079f), V(.026f, .016f, .022f)), -(d - .0005f)), GEAR); }
  s.d *= f; s.n *= f; return s;
}
static S helmet(v3 p0) {
  S s = s0(); const float f = 1.045f; v3 c0 = V(0, 1.545f, .005f), p = add(mul(sub(p0, c0), 1/f), c0); float ax = fabsf(p.x), a = atan2f(p.x, -(p.z - .012f)), aa = fabsf(a); v3 q = V(ax, p.y, p.z);
  float hy = 1.7140f + .0230f*st(.9f, 1.45f, aa) - .072f*st(1.75f, 2.55f, aa); float o = ell(p, V(0, 1.712f, .012f), V(.1130f, .1220f, .1370f)); o = su(o, ell(p, V(0, 1.690f, .040f), V(.1080f, .075f, .1130f)), .03f); float d = mx(o, hy - p.y); d = mx(d, -(o + .0090f)); d = su(d, hypotf(o + .0045f, p.y - hy) - .0050f, .003f); put(&s, d, 0, HARD);
  // cloth cover panels and velcro
  on(&s, mx(band(o, p.x, .0215f, .0020f, .0010f), 1.775f - p.y), KNIT); on(&s, mx(band(o, p.z - .020f, .030f, .0018f, .0010f), mx(fabsf(ax - .070f) - .022f, 1.768f - p.y)), KNIT);
  // rails, shroud, night vision tipped up, battery at the back
  { float z = p.z - .010f; v3 c = V(ax - .1180f + z*z*2.9f, p.y - 1.7550f - z*.10f, z); float r = bx(c, V(.0050f, .0105f, .0560f), .0025f); r = ss(r, bx(V(c.x - .005f, c.y, fabsf(fmodf(z + 1.0f, .0240f) - .012f)), V(.0030f, .0052f, .0060f), .002f), .001f); on(&s, r, METAL); on(&s, bx(sub(c, V(.004f, 0, -.046f)), V(.0040f, .0130f, .0085f), .002f), METAL); }
  { v3 c = rx(sub(p, V(0, 1.7680f, -.1235f)), -.30f); on(&s, bx(c, V(.0190f, .0230f, .0060f), .003f), METAL); on(&s, bx(sub(c, V(0, .004f, -.010f)), V(.0100f, .0130f, .0070f), .002f), METAL); on(&s, cone(p, V(0, 1.7800f, -.1340f), V(0, 1.8020f, -.1500f), .0070f, .0070f), METAL); on(&s, cone(q, V(0, 1.8030f, -.1510f), V(.0300f, 1.8030f, -.1490f), .0075f, .0080f), METAL);
    v3 A = V(.0300f, 1.7930f, -.1440f), B = V(.0300f, 1.8400f, -.1580f); on(&s, tube(q, A, B, .0185f, .003f), METAL); on(&s, tube(q, add(A, V(0, -.0100f, .0046f)), add(A, V(0, .002f, -.001f)), .0150f, .002f), RUBBER); on(&s, tube(q, add(B, V(0, -.010f, .0046f)), add(B, V(0, .0060f, -.0028f)), .0210f, .003f), METAL); on(&s, mx(tube(q, B, add(B, V(0, .0075f, -.0035f)), .0165f, .001f), -9), LENS); }
  { v3 c = sub(p, V(0, 1.7350f, .1560f)); on(&s, bx(c, V(.0420f, .0300f, .0125f), .007f) - .001f*st(.002f, 0, fabsf(c.y)), GEAR); on(&s, cone(q, V(.040f, 1.740f, .1540f), V(.1100f, 1.7600f, .0500f), .0022f, .0022f), RUBBER); }
  on(&s, box(q, V(.0300f, 1.830f, .0350f), V(.0080f, .0080f, .0100f), .003f), LENS); // strobe
  s.d *= f; s.n *= f; return s;
}
static S thigh(v3 q, int L) {
  S s = s0(); float t = (q.y - .505f)/.41f, cx = mix(.112f, .098f, t), cz = mix(-.010f, 0, t), a = atan2f(q.x - cx, -(q.z - cz));
  float d = cone(q, V(.098f, .915f, .002f), V(.111f, .515f, -.006f), .092f, .060f); d = su(d, ell(q, V(.108f, .745f, -.030f), V(.066f, .170f, .056f)), .04f); d = su(d, ell(q, V(.100f, .715f, .036f), V(.056f, .150f, .048f)), .04f); d = su(d, ell(q, V(.108f, .520f, -.022f), V(.052f, .055f, .050f)), .03f);
  d -= folds(q.y, a, .860f, .060f, 78, .0060f, L ? .4f : 1.9f) + folds(q.y, a, .560f, .075f, 92, .0066f, L ? 2.2f : .9f) + .0022f*ridge(q.y*44 + a*2 + sinf(q.y*20)*1.5f); put(&s, d, 0, CLOTH);
  // side seam and cargo pocket
  { v3 c = sub(q, V(.1700f, .715f, .010f)); c = ry(c, .10f); float k = bx(c, V(.0150f, .078f, .058f), .010f); k -= .0028f*ridge(c.y*62 + c.z*30); put(&s, k, .010f, CLOTH); float fl = bx(sub(c, V(.0035f, .066f, 0)), V(.0145f, .021f, .0610f), .004f); on(&s, fl, CLOTH); on(&s, bx(sub(c, V(.0175f, .052f, .034f)), V(.0020f, .007f, .009f), .001f), GEAR); }
  if (!L) { v3 c = rz(sub(q, V(.1800f, .845f, -.018f)), .06f); on(&s, bx(c, V(.0150f, .062f, .030f), .008f), HARD); on(&s, bx(sub(c, V(.002f, .066f, .022f)), V(.0125f, .022f, .017f), .005f), METAL); on(&s, bx(sub(c, V(0, .052f, -.006f)), V(.0110f, .018f, .024f), .004f), METAL); for (int i = 0; i < 2; i++) on(&s, band(d, q.y - (.812f + i*.052f), .0100f, .0034f, .0012f), GEAR); on(&s, box(q, V(.166f, .930f, -.016f), V(.0060f, .062f, .015f), .003f), GEAR); } // holster
  return s;
}
static S shin(v3 q, int L) {
  S s = s0(); float a = atan2f(q.x - .116f, -(q.z - .002f)); float d = cone(q, V(.112f, .510f, -.010f), V(.119f, .200f, .014f), .058f, .046f); d = su(d, ell(q, V(.117f, .380f, .034f), V(.051f, .100f, .044f)), .035f); d = su(d, ell(q, V(.119f, .236f, .012f), V(.066f, .036f, .068f)), .026f);
  d -= folds(q.y, a, .250f, .040f, 120, .0052f, L ? .2f : 1.3f) + folds(q.y, a, .450f, .050f, 96, .0052f, L ? 1.5f : .5f) + .0024f*ridge(q.y*50 - a*2 + sinf(q.y*26 + a)*1.4f); d = mx(d, .208f - q.y); put(&s, d, 0, CLOTH);
  // knee pad: a shell with a raised cap, on two straps
  { v3 c = rx(sub(q, V(.112f, .500f, -.060f)), .05f); float zz = c.z + c.x*c.x*7.5f + c.y*c.y*3.2f; float k = bx(V(c.x, c.y, zz), V(.052f - .010f*st(.02f, -.075f, c.y), .072f, .011f), .010f); put(&s, k, .004f, GEAR); float h = bx(V(c.x, c.y - .004f, zz + .0105f), V(.041f - .008f*st(.02f, -.06f, c.y), .056f, .0075f), .007f); h = ss(h, fabsf(fabsf(c.y - .004f) - .024f) - .0012f, .002f); h = ss(h, bx(V(fabsf(c.x) - .026f, c.y - .004f, zz + .020f), V(.0014f, .018f, .006f), .001f), .002f); on(&s, h, HARD); for (int i = 0; i < 2; i++) on(&s, band(d, q.y - (i ? .458f : .543f), .0115f, .0040f, .0014f), GEAR); }
  return s;
}
static S foot(v3 q) {
  S s = s0(); float d = cone(q, V(.120f, .232f, .020f), V(.121f, .110f, .020f), .0455f, .0430f); d = su(d, cone(q, V(.121f, .072f, .040f), V(.123f, .062f, -.045f), .0430f, .0400f), .030f); d = su(d, ell(q, V(.1255f, .052f, -.112f), V(.0470f, .0370f, .0640f)), .035f); d = su(d, ell(q, V(.120f, .060f, .048f), V(.0390f, .0500f, .0400f)), .02f); d = mx(d, .020f - q.y); put(&s, d, 0, RUBBER);
  { float c = ell(q, V(.1260f, .046f, -.138f), V(.0465f, .0350f, .0460f)); on(&s, mx(c - .0012f, .020f - q.y), RUBBER); on(&s, mx(ell(q, V(.120f, .052f, .056f), V(.0405f, .0440f, .0370f)), .020f - q.y), RUBBER); } // toe and heel caps
  { float t = cl((.060f - q.z)/.24f, 0, 1), hw = mix(.0400f, .0475f, st(.2f, .75f, t))*(1 - .10f*st(.45f, .55f, t)*st(.75f, .60f, t)); v3 a = V(q.x, 0, q.z), c0 = V(.1205f, 0, .046f), c1 = V(.1265f, 0, -.128f); float k = cone(a, c0, c1, hw + .0010f, hw + .0045f); float y = q.y - .0130f; k = bx(V(mx(k, 0), y, 0), V(.0010f, .0125f, .1f), .001f)*.0f + mx(k, fabsf(y) - .0130f); k = mx(k, -mx(fabsf(q.z - .014f) - .0150f, q.y - .0085f)); k = mx(k, -mx(fabsf(fmodf(q.z + 1.0f, .0200f) - .0100f) - .0032f, q.y - .0068f)*1.f); on(&s, k, RUBBER); } // sole, heel and lugs
  { float g = d; for (int i = 0; i < 7; i++) { float t = i/6.f, y = mix(.206f, .100f, t), z = mix(-.0240f, -.0560f, t*t); on(&s, cone(V(fabsf(q.x - .121f), q.y, q.z), V(0, y, z - .0040f), V(.0205f, y + .0060f, z + .0070f), .0030f, .0030f), METAL); } on(&s, mx(band(g, fabsf(q.x - .121f) - .0245f, .0050f, .0030f, .001f), mx(q.z + .004f, .088f - q.y)), RUBBER); on(&s, ring(V(q.x, q.y, q.z), V(.120f, .238f, .020f), V(0, 1, 0), .0440f, .0065f), GEAR); } // laces, eyelets, padded collar
  return s;
}
static S uarm(v3 q, int L) {
  S s = s0(); v3 e = sub(q, SHO); float t = dot(e, AD), u = dot(e, OUTW), fz = -e.z, a = atan2f(u, fz); float d = cone(q, at(SHO, -.010f, 0, 0), ELB, .0560f, .0455f); d = su(d, ell(V(t, u, fz), V(.045f, .012f, 0), V(.080f, .064f, .066f)), .03f); d = su(d, ell(V(t, u, fz), V(.165f, .002f, .016f), V(.075f, .044f, .044f)), .025f); d = su(d, ell(V(t, u, fz), V(.150f, .0f, -.022f), V(.085f, .044f, .040f)), .025f);
  d -= folds(t, a, .060f, .060f, 72, .0050f, L ? .3f : 1.5f) + folds(t, a, .262f, .060f, 98, .0062f, L ? 1.8f : .6f) + .0020f*ridge(t*48 + a*2 + sinf(t*30)*1.3f); put(&s, d, 0, CLOTH);
  on(&s, mx(band(d, t - .078f, .0300f, .0022f, .0010f), mx(fabsf(a - 1.45f) - .52f, -u)), KNIT); on(&s, mx(band(d, t - .078f, .0200f, .0044f, .0010f), mx(fabsf(a - 1.45f) - .36f, -u)), GEAR); return s; // shoulder patch
}
static S farm(v3 q, int L) {
  S s = s0(); v3 e = sub(q, ELB); float t = dot(e, AD), u = dot(e, OUTW), fz = -e.z, a = atan2f(u, fz); float d = cone(q, ELB, WRI, .0480f, .0345f); d = su(d, ell(V(t, u, fz), V(.070f, .006f, .006f), V(.085f, .0450f, .0440f)), .025f); d -= folds(t, a, .0f, .055f, 98, .0056f, L ? 1.8f : .6f) + folds(t, a, .175f, .050f, 130, .0040f, L ? .9f : 2.4f) + .0020f*ridge(t*58 - a*2 + sinf(t*34 + a)*1.3f); d = mx(d, t - .232f); put(&s, d, 0, CLOTH);
  { v3 c = V(t, u, fz); float k = ell(c, V(.004f, .004f, -.040f), V(.048f, .036f, .020f)); put(&s, k, .004f, GEAR); on(&s, ell(c, V(.004f, .004f, -.047f), V(.036f, .026f, .0190f)), HARD); on(&s, band(d, t - .036f, .0090f, .0034f, .0012f), GEAR); } // elbow pad
  on(&s, band(cone(q, ELB, WRI, 0.0480f, .0360f), t - .2230f, .0160f, .0070f, .0025f), RUBBER); on(&s, mx(band(cone(q, ELB, WRI, 0.0480f, .0360f) - .006f, t - .2230f, .0075f, .0030f, .001f), 9*(-u - .02f)), KNIT); // glove cuff
  if (L) { on(&s, band(cone(q, ELB, WRI, 0.0480f, .0360f), t - .188f, .0085f, .0060f, .002f), RUBBER); v3 c = at(ELB, .188f, .046f, .004f), n = OUTW; on(&s, tube(q, c, add(c, mul(n, .0110f)), .0185f, .003f), METAL); on(&s, tube(q, c, add(c, mul(n, .0116f)), .0145f, .0005f), LENS); } // watch
  return s;
}
// a gloved fist round a grip, trigger finger along the guard
static S hand(v3 q0) {
  S s = s0(); const float f = 1.15f; v3 q = add(mul(sub(q0, WRI), 1/f), WRI); v3 e = sub(q, WRI); v3 c = V(dot(e, AD), dot(e, OUTW), -e.z); // along, back of the hand, toward the thumb
  float d = cone(c, V(-.022f, 0, 0), V(.030f, .002f, .002f), .0300f, .0320f); d = su(d, bx(sub(c, V(.056f, .004f, .0f)), V(.036f, .0195f, .0400f), .016f), .016f); put(&s, d, 0, RUBBER);
  for (int i = 0; i < 4; i++) { float o = .0290f - .0193f*i, L = i == 3 ? .86f : 1; v3 a = V(.086f, .010f, o), b = V(.094f, -.022f*L, o*.96f), g = V(.060f, -.040f*L, o*.92f), h = V(.040f, -.030f*L, o*.90f); if (i == 0) { b = V(.110f, -.010f, o + .002f); g = V(.122f, -.030f, o + .001f); h = V(.112f, -.046f, o); } on(&s, cone(c, a, b, .0118f, .0112f), RUBBER); s.d = su(s.d, cone(c, a, b, .0118f, .0112f), .004f); put(&s, cone(c, b, g, .0112f, .0106f), .0035f, RUBBER); put(&s, cone(c, g, h, .0106f, .0096f), .003f, RUBBER); on(&s, ell(c, V(.084f, .0195f, o), V(.0125f, .0075f, .0092f)), HARD); }
  { v3 a = V(.018f, -.006f, .034f), b = V(.052f, -.018f, .050f), g = V(.082f, -.034f, .040f); put(&s, cone(c, a, b, .0165f, .0135f), .010f, RUBBER); put(&s, cone(c, b, g, .0132f, .0112f), .004f, RUBBER); }
  on(&s, bx(sub(c, V(.050f, .0235f, 0)), V(.018f, .0030f, .0240f), .002f), GEAR); s.d *= f; s.n *= f; return s;
}
static void parts(v3 p, S *o) {
  o[PEL] = pelvis(p); o[SPI] = spine(p); o[CHE] = chest(p); o[HEA] = head(p); o[HEL] = helmet(p); v3 r = V(p.x, p.y, p.z), l = V(-p.x, p.y, p.z);
  o[THL] = thigh(l, 1); o[SHL] = shin(l, 1); o[FTL] = foot(l); o[UAL] = uarm(l, 1); o[FAL] = farm(l, 1); o[HAL] = hand(l); o[THR] = thigh(r, 0); o[SHR] = shin(r, 0); o[FTR] = foot(r); o[UAR] = uarm(r, 0); o[FAR] = farm(r, 0); o[HAR] = hand(r);
}
static const float KS[NP] = { 0, .020f, .020f, .006f, .022f, .012f, .005f, .024f, .010f, .005f, .022f, .012f, .005f, .024f, .010f, .005f, 0 };
static S whole(v3 p, int hat) { S o[NP], s; parts(p, o); s = o[0]; for (int i = 1; i < HEL; i++) { if (o[i].n < s.n) { s.n = o[i].n; s.m = o[i].m; } s.d = su(s.d, o[i].d, KS[i]); } if (hat) { if (o[HEL].n < s.n) { s.n = o[HEL].n; s.m = o[HEL].m; } s.d = mn(s.d, o[HEL].d); } return s; }
static S one(v3 p, int w) { return w == 0 ? whole(p, 0) : w == 1 ? whole(p, 1) : helmet(p); }
// fine relief only the texture can hold: weave, stitches, knit, leather grain, scuffs. Height in metres
IN float weave(float u, float v, float f) { float a = sinf(u*f), b = sinf(v*f), c = sinf((u + v)*f*.5f); return a*b*.7f + c*.3f; }
static void limb(v3 p, float *u, float *v) { // cloth runs along the limb it covers
  float ax = fabsf(p.x); if (p.y < .90f) { *v = p.y; *u = atan2f(ax - .113f, -p.z)*.066f; } else if (ax > .20f && p.y < 1.50f && (ax - .205f)*.785f + (p.y - 1.445f)*.62f > -.075f) { v3 e = V(ax - .205f, p.y - 1.445f, p.z); *v = dot(e, AD); *u = atan2f(dot(e, OUTW), -e.z)*.046f; } else { *v = p.y; *u = atan2f(p.x, -p.z)*.150f; }
}
static float relief(v3 p, int m) {
  float u, v; limb(p, &u, &v); float n = fbm(mul(p, 60)); switch (m) {
    case CLOTH: { float g = 1 - st(.0006f, .0016f, fabsf(fmodf(v + 9, .0300f) - .0150f)); float h = 1 - st(.0006f, .0016f, fabsf(fmodf(u + 9, .0300f) - .0150f)); return .00030f*weave(u, v, 1500) + .00034f*mx(g, h) + .0010f*(n - .5f); }
    case GEAR: return .00034f*weave(u, v, 1050) + .0006f*(n - .5f);
    case KNIT: return .00055f*sinf(u*1300)*(.6f + .4f*sinf(v*1300 + 1.2f*sinf(u*1300))) + .0005f*(n - .5f);
    case SKIN: return .00035f*(ns(mul(p, 900)) - .5f) + .0006f*(ns(mul(p, 260)) - .5f);
    case RUBBER: return .00055f*(ns(mul(p, 620)) - .5f) + .0007f*(n - .5f);
    case HARD: return .00022f*(ns(mul(p, 1100)) - .5f) - .0012f*st(.74f, .82f, ns(V(p.x*40, p.y*220, p.z*40)))*st(.55f, .7f, ns(mul(p, 34)));
    case METAL: return .00016f*(ns(mul(p, 1100)) - .5f); } return 0; }
#define SIZE 1.f
#define LOOK_TONE { 1, .60f, .72f, 1.05f, .34f, .06f, .26f, .80f }
#define LOOK_GLOSS { .06f, .08f, .30f, .18f, .16f, 1, .35f, .03f }
#include "calls.h"
void bones(const float *P, long n, float *D) { // distance to each bone's part
#pragma omp parallel for schedule(dynamic, 512)
  for (long i = 0; i < n; i++) { S o[NP]; parts(V(P[i*3], P[i*3+1], P[i*3+2]), o); for (int k = 0; k < HEL; k++) D[i*HEL + k] = o[k].d; } }
