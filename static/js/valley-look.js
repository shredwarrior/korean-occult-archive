/* Phase 1 look for the 3D valley (loaded on /map-test/ through valley-test.js).
   · Terrain: the baked colours stay the art direction; seamless detail textures (tools/textures.py) multiply texture and
     relief into them per ground type — grass, rock (tri-planar on cliffs), path earth, wet mud, forest floor.
   · Water: planar reflection (half res), waves advected downstream along the river, depth tint and shallow see-through,
     foam where the water thins against the shore, moon glint; keeps the eclipse and x-ray uniforms of the old shader.
   · Render: valley-hq.js (AO, bloom, moon shafts, focus blur, grading). */
import { createHQ } from './valley-hq.js';

export async function applyLook(V, { lite = false } = {}) {
  const { THREE, scene, camera, renderer, terrainMesh, waterMat, MOON_POS, MOON_DIR, moonLight, setRenderer, onFrame } = V;
  const Q = new URLSearchParams(location.search);   // debug switches: notex, nowater, norefl, nohq
  const texBase = new URL('../textures/', import.meta.url), loader = new THREE.TextureLoader();
  const tex = (name, srgb) => new Promise(res => loader.load(new URL(`${name}.webp`, texBase).href, t => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); if (srgb) t.colorSpace = THREE.SRGBColorSpace; res(t);
  }, undefined, () => res(null)));

  /* ------------------------------------------------------------------ terrain detail */
  const names = ['grass', 'rock', 'earth', 'mud', 'forest'];
  const maps = await Promise.all(names.flatMap(n => [tex(n, false), tex(n + '_n', false)]));
  if (!Q.has('notex') && maps.every(Boolean) && terrainMesh.geometry.attributes.splat) {
    const u = {}; names.forEach((n, i) => { u['tD_' + n] = { value: maps[i * 2] }; u['tN_' + n] = { value: maps[i * 2 + 1] }; });
    const mat = terrainMesh.material;
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 splat; varying vec4 vSplat; varying vec3 vWP; varying vec3 vWN;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSplat = splat; vWP = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec4 vSplat; varying vec3 vWP; varying vec3 vWN;
uniform sampler2D tD_grass, tD_rock, tD_earth, tD_mud, tD_forest, tN_grass, tN_rock, tN_earth, tN_mud, tN_forest;
vec3 detailNW = vec3(0., 1., 0.);
// two scales, rotated against each other, so the repeat never reads as a grid
vec4 two(sampler2D t, vec2 p, float s){ vec2 a = p / s, b = mat2(.8, -.6, .6, .8) * p / (s * 2.7) + .37; return mix(texture2D(t, a), texture2D(t, b), .4); }
vec4 tri(sampler2D t, vec3 p, vec3 n, float s){ vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z;
  return texture2D(t, p.zy / s) * w.x + texture2D(t, p.xz / s) * w.y + texture2D(t, p.xy / s) * w.z; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
{
  float wr = vSplat.x, we = vSplat.y, wm = vSplat.z, wf = vSplat.w, wg = max(0., 1. - wr - we - wm - wf);
  float sum = wr + we + wm + wf + wg; wr /= sum; we /= sum; wm /= sum; wf /= sum; wg /= sum;
  vec3 n = normalize(vWN); vec2 p = vWP.xz;
  vec3 d = two(tD_grass, p, 5.).rgb * wg + tri(tD_rock, vWP, n, 9.).rgb * wr + two(tD_earth, p, 4.).rgb * we + two(tD_mud, p, 5.).rgb * wm + two(tD_forest, p, 6.).rgb * wf;
  vec3 dn = (two(tN_grass, p, 5.).rgb * wg + tri(tN_rock, vWP, n, 9.).rgb * wr + two(tN_earth, p, 4.).rgb * we + two(tN_mud, p, 5.).rgb * wm + two(tN_forest, p, 6.).rgb * wf) * 2. - 1.;
  float fade = 1. - smoothstep(140., 520., length(vWP - cameraPosition));           // detail fades with distance (no shimmer from afar)
  diffuseColor.rgb *= mix(vec3(1.), d * 2., fade * .9);
  detailNW = normalize(n + vec3(dn.x, 0., dn.y) * 1.1 * fade);
}`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mat3(viewMatrix) * detailNW);');
    };
    mat.roughness = .92; mat.needsUpdate = true;
  } else console.warn('terrain textures or splat weights missing: plain terrain');

  /* ------------------------------------------------------------------ water */
  if (Q.has('nowater') || lite) return;   // lite tier: the classic water shader, the classic render
  const TD = V.terrainData, reflRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  let depthTex = null;
  if (TD) {   // water depth below the surface, 0..4 units → 0..1 (land is 0): drives tint, see-through and foam
    const d = new Uint8Array(TD.nx * TD.nz);
    for (let i = 0; i < d.length; i++) { const h = TD.hmin + TD.q[i] / 65535 * (TD.hmax - TD.hmin); d[i] = h >= 0 ? 0 : Math.min(255, Math.round(-h / 4 * 255)); }
    depthTex = new THREE.DataTexture(d, TD.nx, TD.nz, THREE.RedFormat, THREE.UnsignedByteType); depthTex.magFilter = depthTex.minFilter = THREE.LinearFilter; depthTex.needsUpdate = true;
  }
  const river = V.RIVER.map(([x, z]) => new THREE.Vector2(x, z));
  const reflCam = camera.clone(), texMat = new THREE.Matrix4(), clip = [new THREE.Plane(new THREE.Vector3(0, 1, 0), .05)];
  Object.assign(waterMat.uniforms, {
    tRefl: { value: reflRT.texture }, texMat: { value: texMat }, tDepthW: { value: depthTex }, hasDepth: { value: depthTex ? 1 : 0 }, reflAmt: { value: 1 },
    board: { value: TD ? new THREE.Vector4(TD.x0, TD.z0, (TD.nx - 1) * TD.step, (TD.nz - 1) * TD.step) : new THREE.Vector4() }, river: { value: river },
  });
  waterMat.vertexShader = `#include <common>
#include <fog_pars_vertex>
uniform mat4 texMat; varying vec3 vW; varying vec4 vR;
void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vR = texMat * w; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
  waterMat.fragmentShader = `#include <common>
#include <fog_pars_fragment>
uniform float time, rain, eclipse, alpha, hasDepth, reflAmt; uniform vec3 moonDir; uniform sampler2D tRefl, tDepthW; uniform vec4 board; uniform vec2 river[${river.length}];
varying vec3 vW; varying vec4 vR;
vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453) * 2. - 1.; }
float gn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(dot(h2(i), f), dot(h2(i + vec2(1, 0)), f - vec2(1, 0)), u.x), mix(dot(h2(i + vec2(0, 1)), f - vec2(0, 1)), dot(h2(i + vec2(1, 1)), f - vec2(1, 1)), u.x), u.y); }
vec2 waves(vec2 p){ float e = .15; float a = gn(p) + gn(p * 2.3 + 7.) * .5, b = gn(p + vec2(e, 0.)) + gn((p + vec2(e, 0.)) * 2.3 + 7.) * .5, c = gn(p + vec2(0., e)) + gn((p + vec2(0., e)) * 2.3 + 7.) * .5; return vec2(b - a, c - a) / e; }
void main(){
  vec2 p = vW.xz; float t = time;
  // downstream direction of the nearest river segment, fading out away from the channel
  float best = 1e9; vec2 flow = vec2(0.);
  for (int i = 0; i < ${river.length - 1}; i++) { vec2 a = river[i], b = river[i + 1], ab = b - a; float k = clamp(dot(p - a, ab) / dot(ab, ab), 0., 1.); float d = length(p - a - ab * k); if (d < best) { best = d; flow = normalize(ab); } }
  flow *= 1. - smoothstep(6., 16., best);
  // two-phase flow advection (no stretching), plus slow ambient swell everywhere
  float ph0 = fract(t * .12), ph1 = fract(t * .12 + .5), wt = abs(ph0 - .5) * 2.;
  vec2 g = mix(waves(p * .35 - flow * ph0 * 6.), waves(p * .35 - flow * ph1 * 6. + 3.1), wt) * (.6 + length(flow) * .6);
  g += waves(p * .08 + vec2(t * .03, -t * .02)) * .7 + waves(p * .9 + vec2(-t * .25, t * .18)) * .18;
  vec3 n = normalize(vec3(-g.x * .12, 1., -g.y * .12));
  vec3 v = normalize(cameraPosition - vW);
  float fres = .04 + .96 * pow(1. - max(dot(n, v), 0.), 5.);
  vec2 ruv = vR.xy / vR.w + n.xz * .035;
  vec3 refl = mix(vec3(.02, .05, .07), texture2D(tRefl, ruv).rgb, reflAmt);
  float dep = hasDepth > .5 ? texture2D(tDepthW, (p - board.xy) / board.zw).r : 1.;
  vec3 deep = mix(vec3(.03, .075, .07), vec3(.008, .03, .045), smoothstep(.05, .7, dep));
  vec3 r = reflect(-v, n);
  float md = max(dot(r, moonDir), 0.); float spec = (pow(md, 2400.) * 2.4 + pow(md, 140.) * .035) * (1. - eclipse);
  vec3 c = mix(deep, refl, clamp(fres * 1.15 + .12, 0., .92)) + vec3(1., .93, .78) * spec;
  float edge = 1. - smoothstep(.0, .05, dep), lace = smoothstep(.55, .85, gn(p * 2.6 + flow * t * 1.5 + vec2(t * .12)) * .5 + .5 + gn(p * .6 - t * .05) * .35);
  float foam = edge * lace * hasDepth;   // broken lace where the water thins, drifting with the current
  c = mix(c, vec3(.5, .56, .58), foam * .45);
  float a = alpha * mix(.55, 1., smoothstep(.0, .25, dep));          // shallows see through to the bed
  if (rain > .01) {
    vec2 cell = p * 1.15;
    float phase = fract(sin(dot(floor(cell),vec2(14.32,83.57)))*278.14 + t*1.88);
    float ripple = abs(length(fract(cell)-.5) - phase*.46);
    c += vec3(.18,.32,.42) * rain * (1.-phase) * (1.-smoothstep(0.,.043,ripple));
  }
  gl_FragColor = vec4(c, max(a, foam * .5));
#include <fog_fragment>
}`;
  waterMat.needsUpdate = true;

  /* ------------------------------------------------------------------ render pipeline */
  if (Q.has('nohq')) return;
  const hq = createHQ({ THREE, renderer, scene, camera, MOON_POS, moonLight });
  V.hq = hq;
  let waterObjs = null;
  function reflect() {
    waterObjs = scene.children.filter(o => o.material === waterMat || o.userData.noReflect);   // the water itself, and things too small to see in it
    camera.updateMatrixWorld();
    reflCam.copy(camera); reflCam.position.y = -camera.position.y;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); fwd.y = -fwd.y;
    reflCam.up.set(0, -1, 0); reflCam.lookAt(reflCam.position.clone().add(fwd)); reflCam.updateMatrixWorld(); reflCam.updateProjectionMatrix();
    texMat.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(reflCam.projectionMatrix).multiply(reflCam.matrixWorldInverse);
    waterObjs.forEach(o => { o.userData.beforeReflection = o.visible; o.visible = false; });
    const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.clippingPlanes = clip;
    renderer.setRenderTarget(reflRT); renderer.render(scene, reflCam);
    renderer.clippingPlanes = []; renderer.shadowMap.autoUpdate = auto; waterObjs.forEach(o => o.visible = o.userData.beforeReflection);
  }
  V.dropHQ = () => { setRenderer(null); waterMat.uniforms.reflAmt.value = 0; };   // the frame-rate governor's last step
  setRenderer({
    render(t, dt, o) { if (!Q.has('norefl')) reflect(); hq.render(t, dt, o); },
    resize(w, h) { hq.resize(w, h); reflRT.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); },
    compile: () => hq.compile(),
  });
  console.info('phase 1 look on: textures', maps.every(Boolean), 'splat', !!terrainMesh.geometry.attributes.splat, 'water depth', !!depthTex);
}
