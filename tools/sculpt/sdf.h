// Small kit for sculpting with signed distances: shapes, soft joins, and which material each bit is made of.
#include <math.h>
#include <string.h>
#include <stdlib.h>
typedef struct { float x, y, z; } v3;
#define V(a,b,c) ((v3){(a),(b),(c)})
#define IN static inline
IN v3 add(v3 a, v3 b) { return V(a.x+b.x, a.y+b.y, a.z+b.z); } IN v3 sub(v3 a, v3 b) { return V(a.x-b.x, a.y-b.y, a.z-b.z); } IN v3 mul(v3 a, float k) { return V(a.x*k, a.y*k, a.z*k); }
IN float dot(v3 a, v3 b) { return a.x*b.x + a.y*b.y + a.z*b.z; } IN float len(v3 a) { return sqrtf(dot(a, a)); } IN v3 nrm(v3 a) { return mul(a, 1.f/fmaxf(len(a), 1e-9f)); } IN v3 cross(v3 a, v3 b) { return V(a.y*b.z-a.z*b.y, a.z*b.x-a.x*b.z, a.x*b.y-a.y*b.x); }
IN float mn(float a, float b) { return a < b ? a : b; } IN float mx(float a, float b) { return a > b ? a : b; } IN float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; } IN float mix(float a, float b, float t) { return a + (b - a)*t; }
IN float st(float a, float b, float x) { x = cl((x - a)/(b - a), 0, 1); return x*x*(3 - 2*x); }
IN float su(float a, float b, float k) { float h = mx(k - fabsf(a - b), 0)/k; return mn(a, b) - h*h*k*.25f; } IN float ss(float a, float b, float k) { return -su(-a, b, k); } IN float si(float a, float b, float k) { return -su(-a, -b, k); }
IN v3 rx(v3 q, float a) { float c = cosf(a), s = sinf(a); return V(q.x, q.y*c + q.z*s, -q.y*s + q.z*c); } IN v3 ry(v3 q, float a) { float c = cosf(a), s = sinf(a); return V(q.x*c - q.z*s, q.y, q.x*s + q.z*c); } IN v3 rz(v3 q, float a) { float c = cosf(a), s = sinf(a); return V(q.x*c + q.y*s, -q.x*s + q.y*c, q.z); }
IN float cone(v3 p, v3 a, v3 b, float ra, float rb) { v3 ab = sub(b, a), q = sub(p, a); float t = cl(dot(q, ab)/dot(ab, ab), 0, 1); return len(sub(q, mul(ab, t))) - mix(ra, rb, t); }
IN float ell(v3 p, v3 c, v3 r) { v3 q = sub(p, c), a = V(q.x/r.x, q.y/r.y, q.z/r.z), b = V(a.x/r.x, a.y/r.y, a.z/r.z); float k0 = len(a), k1 = len(b); return k0*(k0 - 1)/mx(k1, 1e-6f); }
IN float bx(v3 q, v3 h, float r) { v3 d = V(fabsf(q.x) - h.x + r, fabsf(q.y) - h.y + r, fabsf(q.z) - h.z + r); return len(V(mx(d.x, 0), mx(d.y, 0), mx(d.z, 0))) + mn(mx(d.x, mx(d.y, d.z)), 0) - r; }
IN float box(v3 p, v3 c, v3 h, float r) { return bx(sub(p, c), h, r); }
IN float tube(v3 p, v3 a, v3 b, float r, float e) { v3 n = sub(b, a); float L = len(n); n = mul(n, 1/L); v3 q = sub(p, a); float t = dot(q, n), rr = len(sub(q, mul(n, t))), x = rr - r + e, y = fabsf(t - L/2) - L/2 + e; return hypotf(mx(x, 0), mx(y, 0)) + mn(mx(x, y), 0) - e; }
IN float ring(v3 p, v3 c, v3 n, float R, float r) { n = nrm(n); v3 q = sub(p, c); float t = dot(q, n); return hypotf(len(sub(q, mul(n, t))) - R, t) - r; }
IN float band(float d, float t, float w, float h, float r) { float x = fabsf(d - h/2) - h/2 + r, y = fabsf(t) - w + r; return hypotf(mx(x, 0), mx(y, 0)) + mn(mx(x, y), 0) - r; } // a strap lying on a surface at distance d, half width w, h thick
IN float h3(int x, int y, int z) { unsigned n = (unsigned)x*73856093u ^ (unsigned)y*19349663u ^ (unsigned)z*83492791u; n = (n << 13) ^ n; n = n*(n*n*15731u + 789221u) + 1376312589u; return (n & 0x7fffffff)/2147483647.f; }
IN float ns(v3 p) { int x = (int)floorf(p.x), y = (int)floorf(p.y), z = (int)floorf(p.z); float a = p.x - x, b = p.y - y, c = p.z - z; a = a*a*(3 - 2*a); b = b*b*(3 - 2*b); c = c*c*(3 - 2*c); return mix(mix(mix(h3(x,y,z), h3(x+1,y,z), a), mix(h3(x,y+1,z), h3(x+1,y+1,z), a), b), mix(mix(h3(x,y,z+1), h3(x+1,y,z+1), a), mix(h3(x,y+1,z+1), h3(x+1,y+1,z+1), a), b), c); }
IN float fbm(v3 p) { return ns(p)*.55f + ns(mul(p, 2.1f))*.28f + ns(mul(p, 4.3f))*.17f; }
IN float ridge(float t) { float s = sinf(t), a = fabsf(s); return (s > 0 ? 1.f : -.75f)*(1 - sqrtf(1 - mn(a, 1)*.998f)) + s*.22f; } // cloth: soft valleys, sharper crests
// what a shape is made of travels with it: the nearest solid at a point names the material
typedef struct { float d, n; int m; } S;
IN S s0(void) { return (S){ 9, 9, 0 }; }
IN void put(S *s, float d, float k, int m) { if (d < s->n) { s->n = d; s->m = m; } s->d = k > 0 ? su(s->d, d, k) : mn(s->d, d); }
IN void on(S *s, float d, int m) { put(s, d, .0025f, m); } // sewn or strapped on
IN void cut(S *s, float d, float k) { s->d = ss(s->d, d, k); s->n = mx(s->n, -d); }
