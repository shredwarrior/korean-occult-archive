/* High-quality render pipeline for the 3D valley (no extra libraries; three.js core only).

   scene → HDR target (MSAA + depth)
     ├─ ambient occlusion   half res, from depth only: crevices, eaves, the feet of trees and houses darken softly
     ├─ bloom              bright-pass then a 5-level down/up chain: lanterns, spirit lights and the moon glow into the air
     ├─ moon shafts        quarter res, radial blur from the moon's screen position, blocked by the ridgelines
     └─ composite          AO · focus blur (depth of field on the selected creature, or the tilt-shift band) · bloom · shafts
                           · split-tone grading (cool shadows, warm lamplight) · vignette · fine grain · ACES · sRGB

   createHQ({ THREE, renderer, scene, camera, MOON_POS, moonLight }) → { render(t, dt, opts), resize(w, h), compile() }
   opts: { tilt (0..1 tilt-shift strength), focusX (0..1 horizontal focus centre), focus (Vector3 | null) } */

const FS_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export function createHQ({ THREE, renderer, scene, camera, MOON_POS, moonLight }) {
  const HF = THREE.HalfFloatType, LIN = THREE.LinearFilter;
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: HF, minFilter: LIN, magFilter: LIN, depthBuffer: false, ...o });
  const depthTex = new THREE.DepthTexture(1, 1); depthTex.type = THREE.UnsignedIntType;
  // no MSAA here: multisampling together with a depth texture renders lit surfaces black on ANGLE/D3D11; the composite does FXAA instead
  const sceneRT = rt(1, 1, { depthBuffer: true, depthTexture: depthTex });
  const aoRT = rt(1, 1), aoBlurRT = rt(1, 1), raysRT = rt(1, 1), raysMaskRT = rt(1, 1);
  const bloomDown = Array.from({ length: 5 }, () => rt(1, 1)), bloomUp = Array.from({ length: 4 }, () => rt(1, 1));

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const fsScene = new THREE.Scene(); fsScene.add(quad);
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); };
  const M = (uniforms, frag, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: FS_VERT, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false, ...o });

  const cam = { near: { value: camera.near }, far: { value: camera.far }, projInv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() } };
  const DEPTH = `#include <packing>
uniform sampler2D tDepth; uniform float near, far; uniform mat4 projInv, proj;
vec3 viewPos(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 c = vec4(uv * 2. - 1., d * 2. - 1., 1.); vec4 v = projInv * c; return v.xyz / v.w; }
float viewZ(vec2 uv){ return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far); }`;

  /* ---- ambient occlusion: 16 samples in a screen-space disc sized to ~3 world units, normal from depth derivatives */
  const aoMat = M({ tDepth: { value: depthTex }, res: { value: new THREE.Vector2() }, ...cam }, `${DEPTH}
uniform vec2 res; varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  float d = texture2D(tDepth, vUv).x; if (d >= .99999) { gl_FragColor = vec4(1.); return; }
  vec3 p = viewPos(vUv), n = normalize(cross(dFdx(p), dFdy(p)));
  float radW = 3.2, rpx = radW * proj[1][1] * .5 * res.y / max(-p.z, 1.), occ = 0., ang = hash(vUv * res) * 6.283;
  for (int i = 0; i < 16; i++) {
    float fi = float(i), a = ang + fi * 2.39996, r = (fi + .5) / 16.;
    vec2 o = vec2(cos(a), sin(a)) * r * rpx / res;
    vec3 v = viewPos(vUv + o) - p; float l = length(v);
    occ += max(0., dot(n, v / l) - .08) * smoothstep(radW * 2.2, radW * .6, l);
  }
  float ao = clamp(1. - occ / 16. * 2.6, 0., 1.);
  gl_FragColor = vec4(mix(ao, 1., smoothstep(700., 1500., -p.z)));     // fade out in the far distance
}`, { extensions: { derivatives: true } });
  const aoBlurMat = M({ tAO: { value: aoRT.texture }, tDepth: { value: depthTex }, res: { value: new THREE.Vector2() }, ...cam }, `${DEPTH}
uniform sampler2D tAO; uniform vec2 res; varying vec2 vUv;
void main(){ float z0 = viewZ(vUv), s = 0., w = 0.;
  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) { vec2 uv = vUv + vec2(x, y) * 1.5 / res; float wt = 1. / (1. + abs(viewZ(uv) - z0) * 2.); s += texture2D(tAO, uv).r * wt; w += wt; }
  gl_FragColor = vec4(s / w); }`);

  /* ---- bloom: soft-knee bright pass into the first level, 4-tap down, tent up */
  const downMat = M({ tSrc: { value: null }, texel: { value: new THREE.Vector2() }, first: { value: 0 } }, `
uniform sampler2D tSrc; uniform vec2 texel; uniform float first; varying vec2 vUv;
void main(){ vec3 c = (texture2D(tSrc, vUv + texel * vec2(-1., -1.)).rgb + texture2D(tSrc, vUv + texel * vec2(1., -1.)).rgb
  + texture2D(tSrc, vUv + texel * vec2(-1., 1.)).rgb + texture2D(tSrc, vUv + texel * vec2(1., 1.)).rgb) * .25;
  if (first > .5) { float l = max(c.r, max(c.g, c.b)); float k = clamp(l - .85, 0., .7); k = k * k / 2.8; c *= max(k, l - 1.2) / max(l, 1e-4); }
  gl_FragColor = vec4(min(c, vec3(60.)), 1.); }`);
  const upMat = M({ tLow: { value: null }, tHigh: { value: null }, texel: { value: new THREE.Vector2() } }, `
uniform sampler2D tLow, tHigh; uniform vec2 texel; varying vec2 vUv;
void main(){ vec3 c = vec3(0.);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(tLow, vUv + vec2(x, y) * texel).rgb * (x == 0 && y == 0 ? 4. : (x == 0 || y == 0 ? 2. : 1.));
  gl_FragColor = vec4(c / 16. + texture2D(tHigh, vUv).rgb, 1.); }`);

  /* ---- moon shafts: bright pixels near the moon, radially smeared outward; ridges and trees cut them into beams */
  const maskMat = M({ tScene: { value: sceneRT.texture }, moon: { value: new THREE.Vector2() }, aspect: { value: 1 } }, `
uniform sampler2D tScene; uniform vec2 moon; uniform float aspect; varying vec2 vUv;
void main(){ vec3 c = texture2D(tScene, vUv).rgb; float l = dot(c, vec3(.3, .55, .15));
  vec2 d = (vUv - moon) * vec2(aspect, 1.); float near = 1. - smoothstep(.02, .32, length(d));
  gl_FragColor = vec4(c * smoothstep(.35, 2.2, l) * near, 1.); }`);
  const raysMat = M({ tMask: { value: raysMaskRT.texture }, moon: { value: new THREE.Vector2() } }, `
uniform sampler2D tMask; uniform vec2 moon; varying vec2 vUv;
void main(){ vec2 dir = (vUv - moon) / 64. * .92; vec2 uv = vUv; vec3 acc = vec3(0.); float decay = 1.;
  for (int i = 0; i < 64; i++) { uv -= dir; acc += texture2D(tMask, uv).rgb * decay; decay *= .968; }
  gl_FragColor = vec4(acc / 64. * 2.4, 1.); }`);

  /* ---- composite */
  const comp = M({
    tScene: { value: sceneRT.texture }, tAO: { value: aoBlurRT.texture }, tBloom: { value: bloomUp[0].texture }, tRays: { value: raysRT.texture },
    tDepth: { value: depthTex }, res: { value: new THREE.Vector2() }, time: { value: 0 }, tilt: { value: 1 }, focusX: { value: .5 },
    focusZ: { value: 0 }, focusOn: { value: 0 }, afUV: { value: new THREE.Vector2(.5, .5) }, afOn: { value: 0 }, rays: { value: 1 }, dbg: { value: +(new URLSearchParams(location.search).get('hqdbg') || 0) }, ...cam,
  }, `${DEPTH}
uniform sampler2D tScene, tAO, tBloom, tRays; uniform vec2 res; uniform float time, tilt, focusX, focusZ, focusOn, rays, dbg, afOn; uniform vec2 afUV; varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 shade(vec2 uv){ return texture2D(tScene, uv).rgb * mix(.3, 1., texture2D(tAO, uv).r); }
float lum(vec3 c){ return sqrt(dot(c / (1. + c), vec3(.299, .587, .114))); }
vec3 fxaa(vec2 uv){   // FXAA 3.11 (console variant) on the HDR buffer, luma taken from a compressed copy
  vec2 px = 1. / res; vec3 cM = texture2D(tScene, uv).rgb;
  float lM = lum(cM), lNW = lum(texture2D(tScene, uv + vec2(-.5, -.5) * px).rgb), lNE = lum(texture2D(tScene, uv + vec2(.5, -.5) * px).rgb),
        lSW = lum(texture2D(tScene, uv + vec2(-.5, .5) * px).rgb), lSE = lum(texture2D(tScene, uv + vec2(.5, .5) * px).rgb);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  if (lMax - lMin < max(.04, lMax * .125)) return cM;
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float rcp = 1. / (min(abs(dir.x), abs(dir.y)) + max((lNW + lNE + lSW + lSE) * .03125, 1. / 128.));
  dir = clamp(dir * rcp, -8., 8.) * px;
  vec3 a = .5 * (texture2D(tScene, uv - dir / 6.).rgb + texture2D(tScene, uv + dir / 6.).rgb);
  vec3 b = a * .5 + .25 * (texture2D(tScene, uv - dir * .5).rgb + texture2D(tScene, uv + dir * .5).rgb);
  float lB = lum(b); return lB < lMin || lB > lMax ? a : b;
}
void main(){
  float z = viewZ(vUv);
  // autofocus: while zooming, focus on whatever is under the pointer (sky under the pointer keeps the old focus)
  float afD = texture2D(tDepth, afUV).x, fZ = mix(focusZ, afD < .99999 ? viewZ(afUV) : focusZ, afOn), fOn = max(focusOn, afOn);
  float band = smoothstep(.14, .5, abs(vUv.y - mix(.5, afUV.y, afOn))) * tilt;                       // miniature lens
  float coc = clamp(abs(z - fZ) / max(fZ, 1.) * mix(1.6, 1.15, afOn) - mix(.12, .18, afOn), 0., 1.) * fOn;   // depth of field on the focus
  float b = max(band * (1. - fOn), coc) * 9.;
  vec3 c = fxaa(vUv) * mix(.3, 1., texture2D(tAO, vUv).r);
  if (b > .25) { vec3 acc = c; float w = 1.;
    for (int i = 1; i < 24; i++) { float a = float(i) * 2.39996, r = sqrt(float(i)) / 4.8; vec2 uv = vUv + vec2(cos(a), sin(a)) * r * b / res;
      float wz = fOn > .5 ? step(fZ * .9, viewZ(uv)) * .5 + .5 : 1.; acc += shade(uv) * wz; w += wz; }
    c = acc / w; }
  c += texture2D(tBloom, vUv).rgb * .55 + texture2D(tRays, vUv).rgb * rays * .85;
  vec2 q = vUv - vec2(focusX, .5); c *= 1. - dot(q * vec2(1., 1.2), q * vec2(1., 1.2)) * .75;
  gl_FragColor = vec4(c, 1.);
  if (dbg > .5) { gl_FragColor = vec4(dbg < 1.5 ? texture2D(tScene, vUv).rgb : dbg < 2.5 ? vec3(texture2D(tAO, vUv).r) : dbg < 3.5 ? texture2D(tBloom, vUv).rgb : vec3(fract(z / 50.)), 1.); }
  #include <tonemapping_fragment>
  vec3 g = pow(max(gl_FragColor.rgb, 0.), vec3(1. / 2.2)); float L = dot(g, vec3(.2126, .7152, .0722));   // grade in display space, not linear
  g = mix(g, g * vec3(.86, .97, 1.12), (1. - smoothstep(0., .45, L)) * .55);                         // cool moonlit shadows
  g = mix(g, g * vec3(1.1, 1.0, .86), smoothstep(.45, 1., L) * .45);                                // warm lamplight highlights
  g = mix(vec3(L), g, 1.08);                                                                         // a touch more saturation
  g = (g - .45) * 1.05 + .45;                                                                          // gentle contrast
  g += (hash(vUv * res + fract(time) * 91.) - .5) * .018;                                            // fine grain
  gl_FragColor.rgb = pow(clamp(g, 0., 1.), vec3(2.2));
  #include <colorspace_fragment>
}`, { toneMapped: true });

  const mp = new THREE.Vector3();
  let W = 1, Hh = 1;
  function resize(w, h) {
    W = w; Hh = h; sceneRT.setSize(w, h);
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1), qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    aoRT.setSize(hw, hh); aoBlurRT.setSize(hw, hh); raysMaskRT.setSize(qw, qh); raysRT.setSize(qw, qh);
    bloomDown.forEach((r, i) => r.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
    bloomUp.forEach((r, i) => r.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
    aoMat.uniforms.res.value.set(hw, hh); aoBlurMat.uniforms.res.value.set(hw, hh); comp.uniforms.res.value.set(w, h);
  }
  function render(t, dt, { tilt = 1, focusX = .5, focus = null } = {}) {
    cam.near.value = camera.near; cam.far.value = camera.far; cam.proj.value.copy(camera.projectionMatrix); cam.projInv.value.copy(camera.projectionMatrixInverse);
    renderer.setRenderTarget(sceneRT); renderer.render(scene, camera);
    pass(aoMat, aoRT); pass(aoBlurMat, aoBlurRT);
    // bloom chain
    let src = sceneRT.texture, sw = W, sh = Hh;
    bloomDown.forEach((r, i) => { downMat.uniforms.tSrc.value = src; downMat.uniforms.texel.value.set(1 / sw, 1 / sh); downMat.uniforms.first.value = i === 0 ? 1 : 0; pass(downMat, r); src = r.texture; sw = r.width; sh = r.height; });
    for (let i = bloomUp.length - 1; i >= 0; i--) {
      const low = i === bloomUp.length - 1 ? bloomDown[i + 1] : bloomUp[i + 1];
      upMat.uniforms.tLow.value = low.texture; upMat.uniforms.tHigh.value = bloomDown[i].texture; upMat.uniforms.texel.value.set(1 / low.width, 1 / low.height); pass(upMat, bloomUp[i]);
    }
    // moon shafts (only when the moon is in front of the camera)
    mp.copy(MOON_POS).project(camera);
    const moonOn = mp.z < 1 && Math.abs(mp.x) < 1.6 && Math.abs(mp.y) < 1.6;
    comp.uniforms.rays.value = moonOn ? (moonLight ? moonLight.intensity / 2.6 : 1) : 0;
    if (moonOn) {
      const m = new THREE.Vector2(mp.x * .5 + .5, mp.y * .5 + .5);
      maskMat.uniforms.moon.value.copy(m); maskMat.uniforms.aspect.value = W / Hh; raysMat.uniforms.moon.value.copy(m);
      pass(maskMat, raysMaskRT); pass(raysMat, raysRT);
    }
    // focus
    comp.uniforms.focusOn.value += ((focus ? 1 : 0) - comp.uniforms.focusOn.value) * Math.min(1, dt * 3);
    if (focus) { mp.copy(focus).applyMatrix4(camera.matrixWorldInverse); comp.uniforms.focusZ.value = -mp.z; }
    comp.uniforms.tilt.value = tilt; comp.uniforms.focusX.value = focusX; comp.uniforms.time.value = t;
    pass(comp, null);
  }
  async function compile() { for (const m of [aoMat, aoBlurMat, downMat, upMat, maskMat, raysMat, comp]) { quad.material = m; await renderer.compileAsync(fsScene, fsCam); } }
  const autofocus = { uv: comp.uniforms.afUV.value, set amount(v) { comp.uniforms.afOn.value = v; }, get amount() { return comp.uniforms.afOn.value; } };
  return { render, resize, compile, autofocus };
}
