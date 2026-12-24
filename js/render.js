// Frame pipeline: sun shadows → floor mirror → scene (HDR) → light shafts → bloom → lens and film look.
import * as THREE from 'three';
import { U, dynRoom } from './shaders.js?v=39';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadGeo = new THREE.BufferGeometry(); quadGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3)); quadGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
const quad = new THREE.Mesh(quadGeo); quad.frustumCulled = false; const quadScene = new THREE.Scene(); quadScene.add(quad);
const pass = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });
const u = v => ({ value: v });

export class Renderer {
  constructor(canvas, Q, touch = false) {
    this.Q = Q; this.touch = touch; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; r.autoClear = false; r.info.autoReset = false;
    r.shadowMap.enabled = true; r.shadowMap.type = Q === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;
    // pr: how many dots per screen unit the room is drawn with, at best. scale: the part of that it can afford right now. out: how many the finished picture has, as many as the screen where possible
    const dpr = window.devicePixelRatio || 1; this.pr = Math.min(dpr, Q === 'high' ? (touch ? 2.5 : 2) : Q === 'medium' ? (touch ? 2 : 1.5) : 1); this.scale = 1; this.most = !touch ? Infinity : Q === 'high' ? 4.6e6 : Q === 'medium' ? 4e6 : 1.8e6; this.maxOut = touch ? dpr : this.pr;
    this.fx = { refl: Q === 'high', vol: Q !== 'low', bloom: true, blur: Q === 'high' }; this.exposure = 1; this.frame = 0;
    const HF = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: Q === 'high' ? 4 : Q === 'medium' ? 2 : 0 }); this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.rtRefl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.rtVol = new THREE.WebGLRenderTarget(4, 4, HF); this.rtVol2 = new THREE.WebGLRenderTarget(4, 4, HF);
    this.rtLens = new THREE.WebGLRenderTarget(4, 4, HF); this.rtLens2 = new THREE.WebGLRenderTarget(4, 4, HF); this.down = []; this.up = []; for (let i = 0; i < 5; i++) { this.down.push(new THREE.WebGLRenderTarget(4, 4, HF)); this.up.push(new THREE.WebGLRenderTarget(4, 4, HF)); }
    // light shafts: march through the air, asking the sun's shadow maps whether each step is lit
    this.mVol = pass(`varying vec2 vUv; uniform sampler2D tD, tFar, tNear; uniform mat4 iVP, farM, nearM; uniform vec3 cam, sun, col, bMin, bMax; uniform float k, fr, hasNear;
      #include <packing>
      void main(){ float z = texture2D(tD, vUv).x; vec4 q = iVP*vec4(vUv*2.-1., z*2.-1., 1.); vec3 P = q.xyz/q.w, d = P - cam; float L = length(d); d /= L; L = min(L, 26.);
        vec3 a = (bMin - cam)/d, b = (bMax - cam)/d, hi = max(a, b); L = min(L, max(min(min(hi.x, hi.y), hi.z), 0.));
        float st = L/float(N), j = fract(52.9829189*fract(dot(gl_FragCoord.xy + fr*vec2(5.588, 3.1), vec2(.06711056, .00583715)))), s = 0.;
        for (int i = 0; i < N; i++) { vec3 p = cam + d*(float(i) + j)*st; vec4 f = farM*vec4(p, 1.); float l = step(f.z - .001, unpackRGBAToDepth(texture2D(tFar, f.xy)));
          if (hasNear > 0. && l > 0.) { vec4 n = nearM*vec4(p, 1.); if (all(greaterThan(n.xy, vec2(0.))) && all(lessThan(n.xy, vec2(1.)))) l *= step(n.z - .001, unpackRGBAToDepth(texture2D(tNear, n.xy))); }
          s += l*(.75 + .25*sin(p.x*.9 + p.y*1.3 + p.z*.7)); }
        float c = dot(d, sun), g = .62, ph = (1. - g*g)/pow(1. + g*g - 2.*g*c, 1.5)*.25 + .22; gl_FragColor = vec4(col*(s*st*ph*k), 1.); }`,
      { tD: u(this.rt.depthTexture), tFar: U.tFar, tNear: u(null), iVP: u(new THREE.Matrix4()), farM: U.farM, nearM: u(new THREE.Matrix4()), cam: u(new THREE.Vector3()), sun: u(new THREE.Vector3()), col: u(new THREE.Vector3()), bMin: u(new THREE.Vector3()), bMax: u(new THREE.Vector3()), k: u(0.011), fr: u(0), hasNear: u(0) }, { N: Q === 'high' ? 22 : 12 });
    this.mBlur = pass('varying vec2 vUv; uniform sampler2D t; uniform vec2 d; void main(){ vec3 c = texture2D(t, vUv).rgb*.2; for (int i = 1; i < 5; i++) { float w = i < 3 ? .14 : .06; c += (texture2D(t, vUv + d*float(i)*1.4).rgb + texture2D(t, vUv - d*float(i)*1.4).rgb)*w; } gl_FragColor = vec4(c, 1.); }', { t: u(null), d: u(new THREE.Vector2()) });
    this.mDown = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 S(vec2 o){ vec3 c = texture2D(t, vUv + o*px).rgb; if (first > 0.) { c = min(c, vec3(24.)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(first*.6, first*2.4, l); c /= 1. + l*.04; float bl = max(0., c.b - max(c.r, c.g*.9)); c = mix(c, vec3(dot(c, vec3(.3,.59,.11))), clamp(bl/max(l*.25, 1e-3), 0., 1.)*.8); } return c; }
      void main(){ vec3 c = S(vec2(0.))*.125 + (S(vec2(-1.,-1.)) + S(vec2(1.,-1.)) + S(vec2(-1.,1.)) + S(vec2(1.,1.)))*.125 + (S(vec2(-2.,0.)) + S(vec2(2.,0.)) + S(vec2(0.,2.)) + S(vec2(0.,-2.)))*.0625 + (S(vec2(-2.,-2.)) + S(vec2(2.,2.)) + S(vec2(-2.,2.)) + S(vec2(2.,-2.)))*.03125; gl_FragColor = vec4(c, 1.); }`, { t: u(null), px: u(new THREE.Vector2()), first: u(0) });
    this.mUp = pass(`varying vec2 vUv; uniform sampler2D t, b; uniform vec2 px; uniform float w; void main(){ vec3 c = texture2D(t, vUv).rgb*4.; for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? vec2(1,0) : i == 1 ? vec2(-1,0) : i == 2 ? vec2(0,1) : vec2(0,-1); c += texture2D(t, vUv + o*px*1.3).rgb*2.; vec2 e = vec2(o.x - o.y, o.x + o.y); c += texture2D(t, vUv + e*px*1.3).rgb; } gl_FragColor = vec4(texture2D(b, vUv).rgb + c/16.*w, 1.); }`, { t: u(null), b: u(null), px: u(new THREE.Vector2()), w: u(1) });
    this.mFinal = pass(`varying vec2 vUv; uniform sampler2D tS, tB, tV, tD, tL, tO; uniform vec4 spot[6]; uniform vec3 spotC[6]; uniform float grain, spots, asp, ao, near, foc, photo, lens, exposure, bloom, time, hurt, low, vig, ca, mb, flash, sat; uniform vec2 px; uniform mat4 iVP, pVP; uniform vec3 cam;
      vec3 agx(vec3 v){ const mat3 M = mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
        v = M*v; v = clamp(log2(max(v, 1e-10)), -12.47393, 4.026069); v = (v + 12.47393)/16.5; vec3 x2 = v*v, x4 = x2*x2; return 15.5*x4*x2 - 40.14*x4*v + 31.96*x4 - 6.868*x2*v + .4298*x2 + .1191*v - .00232; }
      vec3 agxOut(vec3 v){ const mat3 M = mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return max(M*v, vec3(0.)); }
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time)*43758.5453); }
      // edge smoothing on compressed values, so bright sunlit edges don't break into dots
      vec3 T(vec2 p){ vec3 c = max(texture2D(tS, p).rgb, vec3(0.))*exposure; return c/(1. + max(c.r, max(c.g, c.b))); }
      vec3 smoothEdge(vec2 p){ const vec3 L = vec3(.299,.587,.114); vec3 m = T(p); float a = dot(T(p + vec2(-.5,.5)*px), L), b = dot(T(p + vec2(.5,.5)*px), L), e = dot(T(p + vec2(-.5,-.5)*px), L), f = dot(T(p + vec2(.5,-.5)*px), L), M = dot(m, L), lo = min(M, min(min(a, b), min(e, f))), hi = max(M, max(max(a, b), max(e, f)));
        if (hi - lo > max(.03, hi*.12)) { vec2 g = vec2((e + f) - (a + b), (a + e) - (b + f)); g = clamp(g/(min(abs(g.x), abs(g.y)) + max((a + b + e + f)*.03125, .0078)), -8., 8.)*px; vec3 A = .5*(T(p - g*.1667) + T(p + g*.1667)), B = A*.5 + .25*(T(p - g*.5) + T(p + g*.5)); float q = dot(B, L); m = q < lo || q > hi ? A : B; }
        return m/max(1. - max(m.r, max(m.g, m.b)), 1e-3)/exposure; }
      void main(){ vec2 d = vUv - .5; float r2 = dot(d, d); vec3 c; vec2 vel = vec2(0.);
        #ifdef MBLUR
          if (mb > 0.) { float z = texture2D(tD, vUv).x; vec4 q = iVP*vec4(vUv*2.-1., z*2.-1., 1.); vec3 P = q.xyz/q.w; float far = smoothstep(.7, 1.5, distance(P, cam)); vec4 o = pVP*vec4(P, 1.); vel = (vUv - (o.xy/o.w*.5 + .5))*mb*far; float vl = length(vel); vel *= min(1., .013/max(vl, 1e-5)); }
          if (dot(vel, vel) <= 2.5e-6) c = smoothEdge(vUv); else { c = T(vUv); float j = h(vUv) - .5; for (int i = 1; i <= 8; i++) c += T(vUv + vel*((float(i) + j)/8. - .5)); c /= 9.; c = c/max(1. - max(c.r, max(c.g, c.b)), 1e-3)/exposure; }
        #else
          c = smoothEdge(vUv);
        #endif
        if (ca > 0.) { vec2 o = d*r2*ca; c.r = mix(c.r, texture2D(tS, vUv + o).r, .9); c.b = mix(c.b, texture2D(tS, vUv - o).b, .9); }
        if (lens > 0.) { float z = texture2D(tD, vUv).x; vec4 q = iVP*vec4(vUv*2.-1., z*2.-1., 1.); float D = z < .021 ? 0. : distance(q.xyz/q.w, cam); c = mix(c, texture2D(tL, vUv).rgb, lens*smoothstep(3.2, 11., D)*.72); } // seen from army man height, the far side of the room is out of focus
        if (foc > 0.) { float z = texture2D(tD, vUv).x; vec4 q = iVP*vec4(vUv*2.-1., z*2.-1., 1.); float D = distance(q.xyz/q.w, cam)/foc; c = mix(c, texture2D(tL, vUv).rgb, max(smoothstep(1.55, 4.2, D), smoothstep(.62, .20, D))*.94); } // a long lens: only what matters is sharp
        if (near > 0.) { float z = texture2D(tD, vUv).x; if (z < .02) { z *= 50.; z = .004/(1. - z*.99998); c = mix(c, texture2D(tL, vUv).rgb, near*smoothstep(.17, .07, z)*.92); } } // looking down the sights, the back of the gun goes soft
        if (ao > 0.) { float l0 = dot(c, vec3(.3,.59,.11))*exposure; c *= mix(1., mix(texture2D(tO, vUv).r, 1., smoothstep(1.2, 5., l0)), ao); }
        if (spots > 0.) for (int i = 0; i < 6; i++) { vec4 s = spot[i]; if (s.w <= 0.) continue; vec2 q = (vUv - s.xy)*vec2(asp, 1.); float an = atan(q.y, q.x), R = s.z*(1. + .16*sin(an*3. + s.z*900.) + .09*sin(an*5. - s.z*500.)); q.y *= q.y > 0. ? .62 : 1.; float k = smoothstep(R, R*.72, length(q)); if (k > 0.) { float e = length(q)/R; vec3 b = texture2D(tS, vUv - q*(.55 + e*.6)).rgb; float hi = smoothstep(.20, .05, length(q/R - vec2(-.32, .42))); c = mix(c, b*spotC[i]*1.5 + spotC[i]*(.10 + .16*e*e)/exposure + hi*.9/exposure, k*s.w); } } // plastic on your goggles
        c += texture2D(tV, vUv).rgb; c += texture2D(tB, vUv).rgb*bloom; c += vec3(1.,.82,.6)*flash;
        c *= exposure*mix(1., 1. - smoothstep(.1, .62, r2)*.62, vig)*vec3(.965, 1., 1.085);
        c = agx(c); // film response, then a warm, contrasty grade
        float l = dot(c, vec3(.2126,.7152,.0722)); c = pow(max(c, vec3(0.)), vec3(mix(1.30, 1.16, photo)))*1.02; l = dot(c, vec3(.2126,.7152,.0722)); c = l + (c - l)*mix(1.20, 1.07, photo)*sat; c *= mix(vec3(.985,.995,1.03), vec3(1.02,1.,.965), smoothstep(.05,.65,l));
        c = agxOut(c); { float k = smoothstep(0., .07, c.b - max(c.r, c.g))*(1. - smoothstep(.02, .22, (c.r - c.g)/max(c.b, 1e-3))); c.r = mix(c.r, min(c.r, c.g - (c.b - c.g)*.3), k*.9); } // keep skies blue, not lilac
        c = mix(c, vec3(.62,.03,.01)*(.35 + l), clamp(hurt*smoothstep(.05,.42,r2)*1.25, 0., .85)); if (low > 0.) { float g = dot(c, vec3(.3,.59,.11)); c = mix(c, vec3(g)*vec3(1.08,.95,.92), low*.55); }
        c += (h(vUv*vec2(913.,577.)) - .5)*grain; gl_FragColor = vec4(c, 1.); }`,
      { tS: u(this.rt.texture), tB: u(this.up[0].texture), tV: u(null), tD: u(this.rt.depthTexture), tL: u(null), tO: u(null), spot: u(Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0))), spotC: u(Array.from({ length: 6 }, () => new THREE.Vector3())), spots: u(0), grain: u(0.022), asp: u(1), ao: u(0), near: u(0), foc: u(0), photo: u(0), lens: u(0), exposure: u(1), bloom: u(0.09), time: u(0), hurt: u(0), low: u(0), vig: u(1), ca: u(0.012), mb: u(0), flash: u(0), sat: u(1), px: u(new THREE.Vector2()), iVP: u(new THREE.Matrix4()), pVP: u(new THREE.Matrix4()), cam: u(new THREE.Vector3()) }, Q === 'high' ? { MBLUR: 1 } : {});
    // The finished picture, enlarged to the screen's own dots. Stretching alone makes it soft; this looks at the twelve dots around each new one, finds which way the edge runs there,
    // and reads along the edge rather than across it. Then it brings fine detail back up, less so where there is plenty of contrast already
    this.rtOut = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.mCrisp = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 size; uniform float time, amt;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time)*43758.5453); }
      const vec3 L = vec3(.299,.587,.114); vec2 f; vec2 n; vec2 sq; vec3 sum = vec3(0.); float tot = 0.;
      void add(vec3 c, vec2 o){ o -= f; float a = dot(o, n)*sq.x, b = (o.y*n.x - o.x*n.y)*sq.y, r = min(a*a + b*b, 4.), q = 1. - r*.25; q *= q; float w = (1. - r)*q*q; sum += c*w; tot += w; } // close to a Lanczos window of two dots
      #define G(x, y) texelFetch(t, clamp(i + ivec2(x, y), ivec2(0), hi), 0).rgb
      void main(){ vec2 p = vUv*size - .5, fl = floor(p); f = p - fl; ivec2 i = ivec2(fl), hi = ivec2(size) - 1;
        vec2 u = 1. - f; vec4 w = vec4(u.x*u.y, f.x*u.y, u.x*f.y, f.x*f.y); // how much each of the four nearest counts
        vec3 F = G(0,0), g = G(1,0), j = G(0,1), k = G(1,1); float lf = dot(F,L), lg = dot(g,L), lj = dot(j,L), lk = dot(k,L), dith = (h(vUv*vec2(913.,577.)) - .5)*.022;
        if (max(max(lf, lg), max(lj, lk)) - min(min(lf, lg), min(lj, lk)) < .008) { gl_FragColor = vec4(F*w.x + g*w.y + j*w.z + k*w.w + dith, 1.); return; } // nothing to sharpen on a plain wall
        vec3 b = G(0,-1), c = G(1,-1), e = G(-1,0), H = G(2,0), I = G(-1,1), l = G(2,1), N = G(0,2), O = G(1,2);
        float lb = dot(b,L), lc = dot(c,L), le = dot(e,L), lh = dot(H,L), li = dot(I,L), ll = dot(l,L), ln = dot(N,L), lo = dot(O,L);
        vec2 g1 = vec2(lg - le, lj - lb), g2 = vec2(lh - lf, lk - lc), g3 = vec2(lk - li, ln - lf), g4 = vec2(ll - lj, lo - lg);
        vec4 z = mix(w, vec4(.25), .6); float xx = dot(z, vec4(g1.x*g1.x, g2.x*g2.x, g3.x*g3.x, g4.x*g4.x)), yy = dot(z, vec4(g1.y*g1.y, g2.y*g2.y, g3.y*g3.y, g4.y*g4.y)), xy = dot(z, vec4(g1.x*g1.y, g2.x*g2.y, g3.x*g3.y, g4.x*g4.y));
        vec2 d = vec2(xx - yy, 2.*xy); float len = length(d), edge = len/(xx + yy + 2e-4); d = len > 1e-7 ? d/len : vec2(1., 0.); n = vec2(sqrt(max(0., .5 + .5*d.x)), sqrt(max(0., .5 - .5*d.x))*(d.y < 0. ? -1. : 1.)); // across the edge
        edge = smoothstep(.45, .96, edge)*smoothstep(.0002, .004, xx + yy); sq = vec2(1. + .08*edge, 1. - .42*edge); // on a rug or in leaves there is no edge to follow: treat every direction alike
        add(b, vec2(0.,-1.)); add(c, vec2(1.,-1.)); add(e, vec2(-1.,0.)); add(F, vec2(0.)); add(g, vec2(1.,0.)); add(H, vec2(2.,0.)); add(I, vec2(-1.,1.)); add(j, vec2(0.,1.)); add(k, vec2(1.)); add(l, vec2(2.,1.)); add(N, vec2(0.,2.)); add(O, vec2(1.,2.));
        vec3 m = min(min(F, g), min(j, k)), M = max(max(F, g), max(j, k)), o = clamp(sum/tot, m, M);
        vec3 soft = (F*w.x + g*w.y + j*w.z + k*w.w)*.5 + (b + c + e + H + I + l + N + O)*.0625; float con = dot(M - m, L); m = min(m, min(min(b, c), min(min(e, H), min(min(I, l), min(N, O))))); M = max(M, max(max(b, c), max(max(e, H), max(max(I, l), max(N, O)))));
        o = clamp(o + (o - soft)*amt*(.45 + .55*edge)*(1. - .55*smoothstep(.10, .55, con)), m, M);
        gl_FragColor = vec4(o + dith, 1.); }`, { t: u(this.rtOut.texture), size: u(new THREE.Vector2()), time: u(0), amt: u(0.75) });
    // where things meet, less light gets in: found from the depth picture. The hands have their own depth range and scale
    this.rtAO = new THREE.WebGLRenderTarget(4, 4, { ...HF, type: THREE.UnsignedByteType }); this.rtAO2 = new THREE.WebGLRenderTarget(4, 4, { ...HF, type: THREE.UnsignedByteType }); const DEP = `varying vec2 vUv; uniform sampler2D tD, tA; uniform vec2 px, nf, fov; bool hand_;
      float Z(vec2 u){ float d = textureLod(tD, u, 0.).x; hand_ = d < .02; if (hand_) d *= 50.; return nf.x*nf.y/(nf.y - d*(nf.y - nf.x)); }`;
    this.mAO = pass(DEP + `
      vec3 Q(vec2 u){ float z = Z(u); return vec3((u*2. - 1.)*fov*z, -z); }
      void main(){ vec3 P = Q(vUv); bool me = hand_; float z = -P.z; if (z > (me ? 9. : 4.5)) { gl_FragColor = vec4(1.); return; } vec3 a = Q(vUv + vec2(px.x, 0.)) - P, b = P - Q(vUv - vec2(px.x, 0.)), c = Q(vUv + vec2(0., px.y)) - P, d = P - Q(vUv - vec2(0., px.y)); vec3 X = abs(a.z) < abs(b.z) ? a : b, Y = abs(c.z) < abs(d.z) ? c : d, n = normalize(cross(X, Y));
        float R = me ? .030 : .060, r0 = clamp(R/(z*fov.y)*.5, px.y*2.5, .16), j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), s = 0.;
        for (int i = 0; i < 13; i++) { float t = (float(i) + j)/13., w = t*t*.85 + t*.15, g = float(i)*2.39996 + j*6.2832; vec2 u = vUv + vec2(cos(g)*fov.y/fov.x, sin(g))*r0*w; vec3 v = Q(u) - P; if (hand_ != me) continue; float l = dot(v, v), k = max(0., 1. - l/(R*R)); s += max(0., dot(v, n) - z*.0022)*inversesqrt(l + 1e-9)*k*k; }
        float o = 1. - s/13.*(me ? 2.1 : 2.7); gl_FragColor = vec4(clamp(mix(o, 1., smoothstep(me ? 7. : 2.8, me ? 9. : 4.5, z)), 0., 1.), 0., 0., 1.); }`, { tD: u(this.rt.depthTexture), px: u(new THREE.Vector2()), nf: u(new THREE.Vector2()), fov: u(new THREE.Vector2()) });
    this.mAOb = pass(DEP + `uniform vec2 dir; void main(){ float z = Z(vUv), s = texture2D(tA, vUv).r, w = 1.; bool me = hand_; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 u = vUv + dir*float(i); float q = Z(u), k = (hand_ == me ? 1. : 0.)*exp(-abs(q - z)/z*38.)*(1. - abs(float(i))*.2); s += texture2D(tA, u).r*k; w += k; } gl_FragColor = vec4(s/w, 0., 0., 1.); }`, { tD: u(this.rt.depthTexture), tA: u(null), px: u(new THREE.Vector2()), nf: u(new THREE.Vector2()), fov: u(new THREE.Vector2()), dir: u(new THREE.Vector2()) });
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true; this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true; this.mFinal.uniforms.tV.value = this.mFinal.uniforms.tL.value = this.black;
    this.mirror = new THREE.PerspectiveCamera(); this.prevVP = new THREE.Matrix4(); this.resize();
  }
  // Room reflections: photograph each room from its middle, then blur for each roughness level.
  setup(world, scene) {
    this.world = world; this.scene = scene; const r = this.r, Q = this.Q; 
    // whole-house sun map, drawn once
    const sun = world.sun, B = world.bounds, sh = sun.shadow, c = sh.camera, ctr = B.getCenter(new THREE.Vector3()); sun.castShadow = true; sun.position.copy(ctr).addScaledVector(world.sunDir, 45); sun.target.position.copy(ctr); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    const lookQ = new THREE.Matrix4().lookAt(sun.position, ctr, new THREE.Vector3(0, 1, 0)).invert(), e = new THREE.Box3(); for (let i = 0; i < 8; i++) e.expandByPoint(new THREE.Vector3(i & 1 ? B.max.x : B.min.x, i & 2 ? B.max.y : B.min.y, i & 4 ? B.max.z : B.min.z).sub(sun.position).applyMatrix4(lookQ));
    c.left = e.min.x - 0.5; c.right = e.max.x + 0.5; c.bottom = e.min.y - 0.5; c.top = e.max.y + 0.5; c.near = -e.max.z - 6; c.far = -e.min.z + 2; c.updateProjectionMatrix(); const FS = Q === 'high' ? 4096 : 2048; sh.mapSize.set(FS, FS); U.farS.value = 1 / FS;
    const casters = v => { for (const m of world.casters) m.visible = v; }, sm = r.shadowMap, orig = sm.render; sm.render = (l, s, cam) => { casters(true); orig.call(sm, l, s, cam); casters(false); };
    U.nearOn.value = 0; const tmp = new THREE.WebGLRenderTarget(4, 4), dummy = new THREE.PerspectiveCamera(); r.setRenderTarget(tmp); sm.needsUpdate = true; const hold = [...scene.children]; const vis = hold.map(o => o.visible); hold.forEach(o => { if (!o.isLight && !world.casters.includes(o)) o.visible = false; }); r.render(scene, dummy); hold.forEach((o, i) => o.visible = vis[i]); casters(false);
    this.farRT = sh.map; U.tFar.value = sh.map.texture; U.farM.value.copy(sh.matrix); sh.map = null; r.setRenderTarget(null); tmp.dispose();
    // sharp map that follows the camera
    this.near = Q !== 'low'; const NS = Q === 'high' ? 2048 : 1024; if (this.near) { const s = this.nearHalf = Q === 'high' ? 5.5 : 4; sh.mapSize.set(NS, NS); c.left = c.bottom = -s; c.right = c.top = s; c.near = 1; c.far = 60; c.updateProjectionMatrix(); sh.bias = -0.0006; sh.normalBias = 0.006; sh.radius = Q === 'high' ? 59 * 0.018 / (2 * s) : 1.5; U.nearOn.value = 1; } else sm.enabled = true;
    // reflection probes; start from a flat one so every shader compiles only once
    const pm = new THREE.PMREMGenerator(r), CS = Q === 'low' ? 128 : 256, mk = () => new THREE.WebGLCubeRenderTarget(CS, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const flat = new THREE.Scene(); flat.background = new THREE.Color(0.25, 0.23, 0.2); const cu = mk(), cc = new THREE.CubeCamera(0.05, 200, cu); cc.update(r, flat); const env0 = pm.fromCubemap(cu.texture).texture;
    for (const R of world.roomList) { R.env = env0; for (const m of R.mats) m.envMap = env0; } this.setDynEnv(env0);
    this.envs = () => { r.shadowMap.needsUpdate = false; const g = world.moving.visible; for (const R of world.roomList) { for (const o of world.roomList) o.group.visible = true; const cr = mk(), cam = new THREE.CubeCamera(0.05, 200, cr); cam.position.copy(R.rC.value); this.sunFollow(cam.position); r.shadowMap.needsUpdate = this.near; cam.update(r, scene); const t = pm.fromCubemap(cr.texture).texture; R.env = t; cr.dispose(); } for (const R of world.roomList) for (const m of R.mats) m.envMap = R.env; world.moving.visible = g; pm.dispose(); this.setDynEnv(world.rooms.great.env); this.overlayEnv?.(world.rooms.great.env); };
    if (sm.enabled && !this.near) { const s = sun.shadow; sun.castShadow = true; s.mapSize.set(16, 16); }
    this.mVol.uniforms.sun.value.copy(world.sunDir); this.mVol.uniforms.col.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity); this.mVol.uniforms.bMin.value.copy(B.min); this.mVol.uniforms.bMax.value.copy(B.max);
  }
  dynMats = new Set();
  addDyn(m) { this.dynMats.add(m); if (this.dynEnv) m.envMap = this.dynEnv; return m; }
  setDynEnv(t) { if (this.dynEnv === t) return; this.dynEnv = t; for (const m of this.dynMats) m.envMap = t; if (this.world) for (const m of this.world.dynMats) m.envMap = t; }
  // army men need a sharper sun map over a smaller area
  closeUp(on) { if (!this.near) return; const sh = this.world.sun.shadow, c = sh.camera, s = on ? (this.Q === 'high' ? 2.6 : 2.2) : (this.Q === 'high' ? 5.5 : 4); this.nearHalf = s; c.left = c.bottom = -s; c.right = c.top = s; c.updateProjectionMatrix(); sh.normalBias = on ? 0.0022 : 0.006; sh.bias = on ? -0.0003 : -0.0006; if (this.Q === 'high') sh.radius = 59 * 0.018 / (2 * s); }
  sunFollow(p) { const w = this.world, s = w.sun; if (!this.near) return; const L = _m.lookAt(_o, _a.copy(w.sunDir).negate(), _up), tex = this.nearHalf * 2 / s.shadow.mapSize.x; _im.copy(L).invert(); _a.copy(p).applyMatrix4(_im); _a.x = Math.round(_a.x / tex) * tex; _a.y = Math.round(_a.y / tex) * tex; _a.applyMatrix4(L); s.target.position.copy(_a); s.position.copy(_a).addScaledVector(w.sunDir, 32); s.target.updateMatrixWorld(); s.updateMatrixWorld(); }
  resize() {
    const w = innerWidth, h = innerHeight, r = this.r, c = r.domElement, W = Math.max(8, Math.floor(w * this.pr * this.scale)), H = Math.max(8, Math.floor(h * this.pr * this.scale));
    const k = this.pr * this.scale, out = Math.max(k, Math.min(this.maxOut, Math.sqrt(this.most / (w * h)), this.touch ? Math.max(2, k * 1.75) : 9)); /* a phone that struggles spends its time on the room, not on enlarging */ if (this.out !== out || this.cw !== w || this.ch !== h) { this.out = out; this.cw = w; this.ch = h; r.setPixelRatio(out); r.setSize(w, h); } /* only when it really changes, because it wipes the screen */
    this.crisp = W < c.width - 1 || H < c.height - 1; this.rtOut.setSize(this.crisp ? W : 4, this.crisp ? H : 4); this.mCrisp.uniforms.size.value.set(W, H); this.mFinal.uniforms.grain.value = this.crisp ? 0 : 0.022; U.mipB.value = this.crisp ? Math.max(-0.5, Math.log2(W / c.width) * 0.5) : 0; if (W === this.W && H === this.H) return; this.W = W; this.H = H;
    this.rt.setSize(W, H); const s2 = (t, k) => t.setSize(Math.max(4, W >> k), Math.max(4, H >> k)); if (this.Q === 'high') s2(this.rtRefl, 1); if (this.Q !== 'low') { s2(this.rtVol, 1); s2(this.rtVol2, 1); s2(this.rtLens, 1); s2(this.rtLens2, 1); s2(this.rtAO, 1); s2(this.rtAO2, 1); } this.down.forEach((t, i) => s2(t, i + 1)); this.up.forEach((t, i) => s2(t, i + 1));
  }
  // drops land on the glass in front of your eyes, slide and clear
  spatter(color, n) { const U = this.mFinal.uniforms; for (let i = 0; i < n; i++) { const k = this.si = ((this.si || 0) + 1) % 6, s = U.spot.value[k], a = Math.random() * 6.28, r = 0.22 + Math.random() * 0.26; s.set(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.010 + Math.random() ** 2 * 0.034, 1); U.spotC.value[k].set(color.r, color.g, color.b); } }
  dry(dt) { const U = this.mFinal.uniforms; let on = 0; for (const s of U.spot.value) if (s.w > 0) { on = 1; s.w = Math.max(0, s.w - dt * (0.26 + s.w * 0.12)); s.y -= dt * s.z * 0.55 * s.w; } U.spots.value = on; U.asp.value = this.W / this.H; }
  blit(mat, target) { quad.material = mat; this.r.setRenderTarget(target); this.r.render(quadScene, quadCam); }
  render(scene, camera, overlay, o) {
    const r = this.r, w = this.world; this.frame++; r.info.reset(); camera.updateMatrixWorld(); const room = w.see(camera); this.onSee?.(); if (room !== this.room) { this.room = room; w.setDynRoom(room); this.setDynEnv(room.env); }
    this.sunFollow(o.focus || camera.position); r.shadowMap.needsUpdate = this.near;
    if (this.fx.refl && camera.position.y > 0.02) {
      const m = this.mirror; m.copy(camera, false); m.matrixAutoUpdate = false; m.matrixWorld.copy(camera.matrixWorld).premultiply(_flip); m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.projectionMatrix.copy(camera.projectionMatrix);
      // keep handedness: mirror the image sideways too, and flip it back when sampling
      m.matrixWorld.multiply(_flipX); m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.matrixWorldAutoUpdate = false;
      const P = _p.setFromNormalAndCoplanarPoint(_up, _o).applyMatrix4(m.matrixWorldInverse), cp = _v4.set(P.normal.x, P.normal.y, P.normal.z, P.constant), pm = m.projectionMatrix; _q.set((Math.sign(cp.x) + pm.elements[8]) / pm.elements[0], (Math.sign(cp.y) + pm.elements[9]) / pm.elements[5], -1, (1 + pm.elements[10]) / pm.elements[14]); cp.multiplyScalar(2 / cp.dot(_q)); pm.elements[2] = cp.x; pm.elements[6] = cp.y; pm.elements[10] = cp.z + 1 - 0.003; pm.elements[14] = cp.w; m.projectionMatrixInverse.copy(pm).invert();
      U.reflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
      for (const f of w.floors) f.visible = false; U.reflOn.value = 0; w.mirrorLod(true); o.onMirror?.(true); w.gardenMat.uniforms.mir.value = 1; r.setRenderTarget(this.rtRefl); r.clear(); r.render(scene, m); w.mirrorLod(false); o.onMirror?.(false); w.gardenMat.uniforms.mir.value = 0; for (const f of w.floors) f.visible = true; U.tRefl.value = this.rtRefl.texture; U.reflOn.value = 1; r.shadowMap.needsUpdate = false;
    } else U.reflOn.value = 0;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera); if (overlay && o.lens !== undefined && o.hands) { const g = r.getContext(); g.depthRange(0, 0.02); r.render(overlay, camera); g.depthRange(0, 1); } else if (overlay) { r.clearDepth(); r.render(overlay, camera); } // hands sit in front of everything without wiping the room's depth
    _vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const iVP = _ivp.copy(_vp).invert(), f = this.mFinal.uniforms; f.px.value.set(1 / this.rt.width, 1 / this.rt.height);
    if (this.fx.vol) { const v = this.mVol.uniforms; v.iVP.value.copy(iVP); v.cam.value.copy(camera.position); v.fr.value = this.frame % 8; v.k.value += (({ great: 0.0105, hall: 0.011, east: 0.008, play: 0.010, library: 0.012, sun: 0.0032 }[room.name] || 0.01) * (this.air ?? 1) - v.k.value) * 0.05; const sh = w.sun.shadow; v.hasNear.value = this.near && sh.map ? 1 : 0; if (sh.map) { v.tNear.value = sh.map.texture; v.nearM.value.copy(sh.matrix); } this.blit(this.mVol, this.rtVol); const b = this.mBlur.uniforms; b.t.value = this.rtVol.texture; b.d.value.set(1 / this.rtVol.width, 0); this.blit(this.mBlur, this.rtVol2); b.t.value = this.rtVol2.texture; b.d.value.set(0, 1 / this.rtVol.height); this.blit(this.mBlur, this.rtVol); f.tV.value = this.rtVol.texture; } else f.tV.value = this.black;
    f.lens.value = this.Q === 'low' ? 0 : o.lens || 0; f.foc.value = this.Q === 'low' ? 0 : o.foc || 0; if (f.lens.value > 0 || f.foc.value > 0) { const b = this.mBlur.uniforms, w2 = this.rtLens.width, h2 = this.rtLens.height; for (const k of f.foc.value > 0 ? [0.7, 1.3, 2.2] : [0.7, 1.3]) { b.t.value = k === 1 ? this.rt.texture : this.rtLens2.texture; b.d.value.set(k / w2, 0); this.blit(this.mBlur, this.rtLens); b.t.value = this.rtLens.texture; b.d.value.set(0, k / h2); this.blit(this.mBlur, this.rtLens2); } f.tL.value = this.rtLens2.texture; }
    const ao = this.Q !== 'low' && this.fx.ao !== false ? o.ao || 0 : 0; f.ao.value = ao; f.photo.value = o.photo || 0; f.near.value = f.lens.value > 0 ? o.ads || 0 : 0; if (ao > 0) { const A = this.mAO.uniforms, b = this.mAOb.uniforms, w2 = this.rtAO.width, h2 = this.rtAO.height, t = Math.tan(camera.fov * Math.PI / 360); for (const q of [A, b]) { q.px.value.set(1 / w2, 1 / h2); q.nf.value.set(camera.near, camera.far); q.fov.value.set(t * camera.aspect, t); } this.blit(this.mAO, this.rtAO); b.tA.value = this.rtAO.texture; b.dir.value.set(1 / w2, 0); this.blit(this.mAOb, this.rtAO2); b.tA.value = this.rtAO2.texture; b.dir.value.set(0, 1 / h2); this.blit(this.mAOb, this.rtAO); f.tO.value = this.rtAO.texture; }
    { const d = this.mDown.uniforms; let src = this.rt; const n = this.Q === 'low' ? 4 : 5; for (let i = 0; i < n; i++) { d.t.value = src.texture; d.px.value.set(1 / src.width, 1 / src.height); d.first.value = i ? 0 : 1.6 / Math.max(0.5, this.exposure); this.blit(this.mDown, this.down[i]); src = this.down[i]; }
      const p = this.mUp.uniforms; let up = this.down[n - 1]; for (let i = n - 2; i >= 0; i--) { p.t.value = up.texture; p.b.value = this.down[i].texture; p.px.value.set(1 / up.width, 1 / up.height); p.w.value = 1.15; this.blit(this.mUp, this.up[i]); up = this.up[i]; } }
    f.iVP.value.copy(iVP); f.pVP.value.copy(this.frame > 2 ? this.prevVP : _vp); f.cam.value.copy(camera.position); f.time.value = this.frame % 97 * 0.13; f.exposure.value = this.exposure; f.hurt.value = o.hurt || 0; f.low.value = o.low || 0; f.mb.value = this.fx.blur && !((o.shock || 0) > 0.03) ? (o.blur ?? 0) : 0; f.flash.value = o.flash || 0; f.ca.value = (o.shock || 0) > 0.03 ? o.shock * 0.035 : 0; f.sat.value = o.sat ?? 1;
    if (this.crisp) { this.blit(this.mFinal, this.rtOut); this.mCrisp.uniforms.time.value = f.time.value; this.blit(this.mCrisp, null); } else this.blit(this.mFinal, null); this.prevVP.copy(_vp);
  }
}
const _m = new THREE.Matrix4(), _im = new THREE.Matrix4(), _vp = new THREE.Matrix4(), _ivp = new THREE.Matrix4(), _flip = new THREE.Matrix4().makeScale(1, -1, 1), _flipX = new THREE.Matrix4().makeScale(-1, 1, 1), _o = new THREE.Vector3(), _a = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _p = new THREE.Plane(), _v4 = new THREE.Vector4(), _q = new THREE.Vector4();
