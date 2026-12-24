// Lighting model shared by every material.
// Static surfaces use light that was path-traced ahead of time (lightmaps, or light stored per vertex).
// Anything that moves samples a 3D grid of light probes. Reflections are captured per room and
// corrected for the room's shape; floors add a true mirror pass. Direct sun is real time.
import * as THREE from 'three';

export const U = { // uniforms shared by all lit materials
  tP0: { value: null }, tP1: { value: null }, tP2: { value: null }, tP3: { value: null }, pA: { value: new THREE.Vector3() }, pB: { value: new THREE.Vector3() },
  tFar: { value: null }, farM: { value: new THREE.Matrix4() }, farS: { value: 1 / 2048 }, nearOn: { value: 1 },
  tRefl: { value: null }, reflM: { value: new THREE.Matrix4() }, reflOn: { value: 0 },
  dead: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, 0)) }, time: { value: 0 },
  tShade: { value: null }, shadeM: { value: new THREE.Vector4(1, 1, 0, 0) }, shadeOn: { value: 0 }, macro: { value: 0 }, mipB: { value: 0 }, // army men: soft shadows under the toys, and extra surface detail up close. mipB: finer textures when the picture is going to be enlarged
};
// lighting for the room the camera is in, used by things that move
export const dynRoom = { rMin: { value: new THREE.Vector3(-1, -1, -1) }, rMax: { value: new THREE.Vector3(1, 1, 1) }, rC: { value: new THREE.Vector3() }, avg: { value: 0.3 } };

const C = THREE.ShaderChunk;
// sample baked light inside the triangle, so thin edges never read past it
for (const s of ['uv_pars_vertex', 'uv_pars_fragment', 'color_pars_vertex', 'color_pars_fragment', 'shadowmap_pars_vertex', 'shadowmap_pars_fragment']) C[s] = C[s].replace(/varying (vec2 vLightMapUv;|vec[34] vColor;|vec4 vDirectionalShadowCoord\[)/g, 'centroid varying $1');
// the sun is worked out only for surfaces that face it and that it actually reaches
C.lights_fragment_begin = C.lights_fragment_begin.replace(/\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap/, 'dot( geometryNormal, directLight.direction ) <= 0. ? 0. : ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap').replace(/(\t+)RE_Direct\( directLight,/g, '$1if ( directLight.color.r + directLight.color.g > 0. ) RE_Direct( directLight,');
C.envmap_physical_pars_fragment += /* glsl */`
#ifdef TA_LIT
  uniform sampler3D tP0, tP1, tP2, tP3; uniform vec3 pA, pB, rMin, rMax, rC; uniform float avg;
  uniform sampler2D tFar; uniform mat4 farM; uniform float farS; uniform float nearOn;
  centroid varying vec3 vWP;
  #ifdef USE_LIGHTMAP
    uniform sampler2D tShade; uniform vec4 shadeM; uniform float shadeOn;
  #endif
  vec3 taProbe(vec3 p, vec3 n) { vec3 u = p * pA + pB, a = max(texture(tP0, u).rgb, vec3(1e-4)), x = 1. + (n.x * texture(tP1, u).rgb + n.y * texture(tP2, u).rgb + n.z * texture(tP3, u).rgb) / a; return a * .5 * (x + sqrt(x * x + .30)); } // no colour ever drops to nothing on the far side: between window and fire that made a rainbow
  float taLum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
  #ifdef TA_VL
    centroid varying vec3 vIrr; uniform float vlR;
  #endif
  #ifdef TA_FLOOR
    uniform sampler2D tRefl; uniform mat4 reflM; uniform float reflOn;
  #endif
  #ifdef USE_ENVMAP
  vec3 taEnv(vec3 V, vec3 N, float rough) {
    vec3 R = inverseTransformDirection(normalize(mix(reflect(-V, N), N, rough * rough)), viewMatrix);
    vec3 a = (rMax - vWP) / R, b = (rMin - vWP) / R, m = max(a, b); float f = max(min(min(m.x, m.y), m.z), 0.);
    vec3 P = mix(vWP + R * f - rC, R * f, rough * rough); // very rough surfaces need no shape correction
    return textureCubeUV(envMap, normalize(P), rough).rgb * envMapIntensity;
  }
  #endif
#endif
`;
// full sun on bare metal is brighter than any screen: roll it off instead of letting it burn out
C.lights_fragment_end += /* glsl */`
#ifdef TA_RM
  { vec3 s_ = reflectedLight.directSpecular; float l_ = max(s_.r, max(s_.g, s_.b)); reflectedLight.directSpecular = s_ / (1. + l_ * .55); vec3 i_ = reflectedLight.indirectSpecular; l_ = max(i_.r, max(i_.g, i_.b)); reflectedLight.indirectSpecular = i_ / (1. + l_ * .30); }
#endif
`;
const maps0 = C.lights_fragment_maps;
C.lights_fragment_maps = /* glsl */`
#if defined(TA_LIT) && defined(RE_IndirectDiffuse)
  vec3 taN = inverseTransformDirection(geometryNormal, viewMatrix), taE;
  #if defined(TA_VL)
    { vec3 q = clamp(vIrr, 0., 1.); taE = q * q * vlR; }
  #elif defined(USE_LIGHTMAP)
    taE = texture2D(lightMap, vLightMapUv).rgb * lightMapIntensity;
    if (shadeOn > 0. && vWP.y < .06) { vec2 q = vWP.xz * shadeM.xy + shadeM.zw; if (all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.)))) taE *= texture2D(tShade, q).r; }
  #else
    #ifdef TA_SOFT
      { vec3 u_ = (vWP + taN * .06) * pA + pB, a_ = texture(tP0, u_).rgb, k_ = vec3(taLum(texture(tP1, u_).rgb), taLum(texture(tP2, u_).rgb) + .02 * taLum(a_), taLum(texture(tP3, u_).rgb)); // small figures: find where most of the light comes from, and let it shape them
        float w_ = dot(taN, normalize(k_ + 1e-5)) * .5 + .5; taE = mix(taProbe(vWP + taN * .06, taN), a_ * (.30 + 1.62 * w_ * w_), .78); }
    #else
      taE = taProbe(vWP + taN * .06, taN);
    #endif
  #endif
  #ifdef TA_AO
    taE *= TA_AO;
  #endif
  #if defined(TA_HQ) && defined(USE_NORMALMAP) && (defined(TA_VL) || defined(USE_LIGHTMAP))
    { // let surface detail catch the baked light too
      vec3 g = inverseTransformDirection(nonPerturbedNormal, viewMatrix), q = vWP + g * .12;
      float a = taLum(taProbe(q, g)), b = taLum(taProbe(q, taN)); taE *= clamp((b + .01) / (a + .01), .45, 1.7);
    }
  #endif
  #if defined(TA_VL) || defined(USE_LIGHTMAP)
    // the underside of a skirting board or a cupboard, right on the floor: a dark crease, not daylight from below
    taE *= 1. - .92 * smoothstep(.02, .30, -taN.y) * (1. - smoothstep(.03, .07, vWP.y));
  #endif
  irradiance += taE * PI;
  #ifdef TA_SOFT
    { // plastic is a little see-through: light comes in from behind and glows along the edges
      float fr_ = pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 2.6); irradiance += (taProbe(vWP - taN * .05, -taN) * .12 + taProbe(vWP + vec3(0., .06, 0.), vec3(0., 1., 0.)) * fr_ * .60) * PI * TA_AO;
    }
  #endif
  #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
    float taOcc = mix(1., clamp(taLum(taE) / avg, .06, 1.5), .82 - .4 * metalnessFactor);
    radiance += taEnv(geometryViewDir, geometryNormal, material.roughness) * taOcc;
    #ifdef TA_FLOOR
      if (reflOn > 0.) {
        vec4 rc = reflM * vec4(vWP, 1.); vec2 ru = rc.xy / rc.w + (taN.xz) * .05; float lod = material.roughness * 5.2;
        float ra = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832; vec2 px = exp2(lod) * 1.7 / vec2(textureSize(tRefl, 0)); vec3 rf = vec3(0.);
        for (int i = 0; i < 8; i++) { float r = sqrt((float(i) + .5) / 8.), t = float(i) * 2.39996 + ra; rf += min(textureLod(tRefl, ru + vec2(cos(t), sin(t)) * r * px, max(0., lod - .8)).rgb, vec3(2.6)); }
        radiance = mix(radiance, rf * .125, reflOn);
      }
    #endif
    #ifdef USE_CLEARCOAT
      clearcoatRadiance += taEnv(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness) * taOcc;
    #endif
  #endif
#else
${maps0}
#endif
`;
// Sun shadows: penumbras widen with distance from whatever casts them. Outside the sharp map
// around the player, a map of the whole house (drawn once) takes over.
C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(/#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \)[\s\S]*?#elif defined\( SHADOWMAP_TYPE_VSM \)/, /* glsl */`#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
    float ta = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, tb = 0., tn = 0.; vec2 tx = 1. / shadowMapSize;
    for (int i = 0; i < 6; i++) { float r = sqrt((float(i) + .5) / 6.), t = float(i) * 2.39996 + ta; float d = unpackRGBAToDepth(texture2D(shadowMap, shadowCoord.xy + vec2(cos(t), sin(t)) * r * .010)); if (d < shadowCoord.z) { tb += d; tn += 1.; } }
    if (tn > 5.5) shadow = 0.; else if (tn > 0.) { float pr = clamp((shadowCoord.z - tb / tn) * shadowRadius, tx.x * 1.3, .02); shadow = 0.;
      for (int i = 0; i < 14; i++) { float r = sqrt((float(i) + .5) / 14.), t = float(i) * 2.39996 + ta; shadow += texture2DCompare(shadowMap, shadowCoord.xy + vec2(cos(t), sin(t)) * r * pr, shadowCoord.z); } shadow /= 14.; }
    #elif defined( SHADOWMAP_TYPE_VSM )`)
  .replace('return mix( 1.0, shadow, shadowIntensity );', /* glsl */`
    #ifdef TA_LIT
      vec2 e = abs(shadowCoord.xy - .5); float near = nearOn * smoothstep(.5, .45, max(e.x, e.y)) * step(shadowCoord.z, 1.);
      if (near < 1.) {
        vec3 gn = inverseTransformDirection(normalize(vNormal), viewMatrix) * (gl_FrontFacing ? 1. : -1.); vec4 f = farM * vec4(vWP + gn * .035, 1.); f.z -= .0005; float s = 0., ja = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832;
        for (int i = 0; i < TA_FAR; i++) { float r = sqrt((float(i) + .5) / float(TA_FAR)), t = float(i) * 2.39996 + ja; s += step(f.z, unpackRGBAToDepth(texture2D(tFar, f.xy + vec2(cos(t), sin(t)) * r * farS * 1.7))); }
        shadow = mix(s / float(TA_FAR), shadow, near);
      }
    #endif
    return mix( 1.0, shadow, shadowIntensity );`);

const HOOK_V = /* glsl */`
  { vec4 w_ = vec4(transformed, 1.);
  #ifdef USE_BATCHING
    w_ = batchingMatrix * w_;
  #endif
  #ifdef USE_INSTANCING
    w_ = instanceMatrix * w_;
  #endif
  vWP = (modelMatrix * w_).xyz; }`;

// kind: 'lm' (lightmap) | 'vl' (light stored per vertex) | 'dyn' (light probes)
export function lit(mat, { kind = 'dyn', room = dynRoom, quality = 'high', floor = false, lamp = false, rm = false, ao = '', extraU = {}, v = '', f = '', fMap = '', vPars = '', fPars = '', vPos = '', soft = false } = {}) {
  mat.defines = { ...mat.defines, TA_LIT: 1, TA_FAR: quality === 'high' ? 8 : 4 };
  if (kind === 'vl') mat.defines.TA_VL = 1; if (floor) mat.defines.TA_FLOOR = 1; if (quality === 'high') mat.defines.TA_HQ = 1;
  if (lamp) mat.defines.TA_LAMP = 1; if (rm) mat.defines.TA_RM = 1; if (soft) mat.defines.TA_SOFT = 1; if (ao) mat.defines.TA_AO = ao;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { rMin: room.rMin, rMax: room.rMax, rC: room.rC, avg: room.avg, vlR: litR }, extraU);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      centroid varying vec3 vWP;
      #ifdef TA_VL
        attribute vec4 irr; centroid varying vec3 vIrr;
      #endif
      #ifdef TA_RM
        attribute vec4 _rm; centroid varying vec4 vRM;
      #endif
      ${vPars}`).replace('#include <project_vertex>', `#include <project_vertex>${HOOK_V}
      #ifdef TA_VL
        vIrr = irr.rgb;
      #endif
      #ifdef TA_RM
        vRM = _rm;
      #endif
      ${v}`);
    if (vPos) s.vertexShader = s.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + vPos);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      #ifdef TA_RM
        centroid varying vec4 vRM;
      #endif
      #ifdef TA_LAMP
        uniform vec4 dead[8]; uniform float time;
      #endif
      uniform float mipB;
      #if defined(USE_MAP) && !defined(TA_RM)
        uniform float macro;
      #endif
      ${fPars}`)
      .replace('#include <map_fragment>', `${C.map_fragment.replace('texture2D( map, vMapUv )', 'texture2D( map, vMapUv, mipB )')}
        #if defined(USE_MAP) && !defined(TA_RM)
          if (macro > 0.) { float mk = macro * smoothstep(1.5, .15, distance(vWP, cameraPosition)); if (mk > 0.) { float a = dot(textureLod(map, vMapUv, 9.).rgb, vec3(.33)), d = dot(texture2D(map, vMapUv * 6.3 + .37).rgb, vec3(.33)), e = dot(texture2D(map, vMapUv * 23.7 + .11).rgb, vec3(.33)); diffuseColor.rgb *= mix(1., clamp(1. + ((d + e * .8) / max(a, .02) - 1.8) * .55, .62, 1.38), mk); } }
        #endif\n${fMap}`)
      .replace('#include <normal_fragment_maps>', C.normal_fragment_maps.replace(/texture2D\( normalMap, vNormalMapUv \)/g, 'texture2D( normalMap, vNormalMapUv, mipB )'))
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        #ifdef TA_RM
          roughnessFactor = vRM.x;
        #endif`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        #ifdef TA_RM
          metalnessFactor = vRM.y;
        #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef TA_RM
          totalEmissiveRadiance += diffuseColor.rgb * vRM.z * 16.;
        #endif
        #ifdef TA_LAMP
          for (int i = 0; i < 8; i++) { float d_ = step(distance(vWP, dead[i].xyz), .62); float ag = time - dead[i].w; totalEmissiveRadiance *= 1. - d_ * (ag < .5 ? step(.45, fract(sin(floor(ag * 34.)) * 43758.5)) : 1.); }
        #endif
        ${f}`);
  };
  const key = [kind, floor, lamp, rm, ao, quality, v.length, f.length, fMap.length, fPars.length, vPos.length, soft].join();
  mat.customProgramCacheKey = () => key;
  return mat;
}
export const litR = { value: 6 };

// Probe lookup on the CPU, for effects and exposure.
export class Probes {
  constructor(buf, info, S) {
    const [X, Y, Z] = info.dim, n = X * Y * Z * 4, h = new Uint16Array(buf); this.X = X; this.Y = Y; this.Z = Z; this.S = S; this.info = info;
    this.tex = [0, 1, 2, 3].map(i => { const t = new THREE.Data3DTexture(h.slice(i * n, i * n + n), X, Y, Z); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; });
    this.a = new Float32Array(X * Y * Z * 3); for (let i = 0, j = 0; i < n; i += 4) { this.a[j++] = THREE.DataUtils.fromHalfFloat(h[i]); this.a[j++] = THREE.DataUtils.fromHalfFloat(h[i + 1]); this.a[j++] = THREE.DataUtils.fromHalfFloat(h[i + 2]); }
    U.tP0.value = this.tex[0]; U.tP1.value = this.tex[1]; U.tP2.value = this.tex[2]; U.tP3.value = this.tex[3];
    const k = 1 / (S * info.st); U.pA.value.set(k / X, k / Y, k / Z); U.pB.value.set((-info.o[0] / info.st + 0.5) / X, (-info.o[1] / info.st + 0.5) / Y, (-info.o[2] / info.st + 0.5) / Z);
  }
  at(p, out) {
    const i = this.info, c = (v, m) => Math.max(0, Math.min(m - 1, Math.round(v))), k = (c((p.z / this.S - i.o[2]) / i.st, this.Z) * this.Y + c((p.y / this.S - i.o[1]) / i.st, this.Y)) * this.X + c((p.x / this.S - i.o[0]) / i.st, this.X);
    return out.setRGB(this.a[k * 3], this.a[k * 3 + 1], this.a[k * 3 + 2]);
  }
}
