/* Phase 2 for the 3D valley (loaded on /map-test/ through valley-test.js): the model starts to breathe.
   · Wind: trees, dead trees and reeds bend from the root, more at the tip, with slow gusts rolling across the valley.
   · Grass: instanced tufts over the grassy ground of the bake (splat weights), coloured from the ground beneath,
     bending in the same wind, shrinking away with distance so the overview stays clean.
   · Figures: a soft contact shadow under each painted figure and a slow breath (sway and rise), so they stand on
     the land instead of floating over it. */

export async function applyLife(V, { lite = false } = {}) {
  const { THREE, scene, camera, onFrame, forestMeshes, KIT, worldSprites, FIGURE_ORDER } = V;
  const time = { value: 0 }, wind = { value: new THREE.Vector2(.8, .45).normalize() };
  onFrame.push(t => { time.value = t; });

  // shared GLSL: a gust field that travels along the wind, plus a quicker flutter
  const gustPower = { value: 1 };
  onFrame.push(() => { gustPower.value = 1 + (V.weather?.rain || 0) * 1.15; });
  const WIND = `
uniform float gustPower;
uniform float uTime; uniform vec2 uWind;
vec2 windAt(vec2 p, float tip){
  float g = .55 + .45 * sin(dot(p, uWind) * .045 - uTime * .9) * sin(p.x * .013 + p.y * .021 + uTime * .23);
  float f = sin(uTime * 2.1 + p.x * .31 + p.y * .17) * .35 + sin(uTime * 3.7 + p.y * .5) * .15;
  return (uWind * (g * 1.1 + .25) + vec2(-uWind.y, uWind.x) * f * .6) * tip * gustPower;
}`;

  /* ------------------------------------------------------------------ wind on the forest */
  const TIP = { pine0: .32, pine1: .32, pine2: .32, broad0: .26, broad1: .26, maple: .26, dead0: .12, dead1: .12, reeds: .55, ginkgo: .2 };
  const byGeo = new Map(Object.entries(KIT).map(([n, k]) => [k.main, n]));
  const windMats = new Map();
  for (const m of forestMeshes) {
    const name = byGeo.get(m.geometry); if (!(name in TIP)) continue;
    const hgt = KIT[name].size[1] || 6;
    const key = name;
    if (!windMats.has(key)) {
      const mat = m.material.clone();
      mat.onBeforeCompile = sh => {
        sh.uniforms.uTime = time; sh.uniforms.uWind = wind; sh.uniforms.gustPower = gustPower;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', `#include <common>${WIND}`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
{ vec2 root = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xz;
  float k = clamp(position.y / ${hgt.toFixed(2)}, 0., 1.); k *= k;
  vec2 w = windAt(root, ${(TIP[name] * hgt).toFixed(3)}) * k;
  mat3 inv = inverse(mat3(instanceMatrix));            // world-space bend → the model's own axes
  transformed += inv * vec3(w.x, -dot(w, w) * .15, w.y) * length(instanceMatrix[0].xyz); }
#endif`);
      };
      mat.customProgramCacheKey = () => 'wind-' + key;
      windMats.set(key, mat);
    }
    m.material = windMats.get(key);
  }

  /* ------------------------------------------------------------------ grass tufts */
  const TD = V.terrainData;
  if (TD?.splat && !lite && !new URLSearchParams(location.search).has('nograss')) {
    // one tuft = 7 tapered blades fanned around the root (21 vertices); y runs 0 (root) → 1 (tip)
    const pos = [], bladeUV = [];
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + Math.sin(i * 7.3) * .4, r = .12 + (i % 3) * .1, lean = .18 + (i % 2) * .12, w = .07, h = .75 + ((i * 37) % 5) * .09;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r, px = -Math.sin(a) * w, pz = Math.cos(a) * w;
      pos.push(cx - px, 0, cz - pz, cx + px, 0, cz + pz, cx + Math.cos(a) * lean, h, cz + Math.sin(a) * lean);
      bladeUV.push(0, 0, 1, 0, .5, 1);
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(bladeUV, 2));
    const N = 90000, off = new Float32Array(N * 4), col = new Float32Array(N * 3);
    const { nx, nz, step, x0, z0, hmin, hmax, q, c8, splat } = TD;
    const lut = Float32Array.from({ length: 256 }, (_, v) => (v /= 255, v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
    const hAt = (gx, gz) => hmin + q[gz * nx + gx] / 65535 * (hmax - hmin);
    let seed = 4242; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const feet = worldSprites.filter(sp => sp.parent === scene).map(sp => [sp.position.x, sp.position.z]);
    let n = 0;
    for (let tries = 0; tries < N * 6 && n < N; tries++) {
      const fx = rnd() * (nx - 2), fz = rnd() * (nz - 2), gx = Math.floor(fx), gz = Math.floor(fz), tx = fx - gx, tz = fz - gz, i = gz * nx + gx;
      const s = splat.subarray(i * 4, i * 4 + 4), grass = 1 - (s[0] + s[1] + s[2] + s[3]) / 255;
      if (grass < .35 + rnd() * .4) continue;
      const h = (hAt(gx, gz) * (1 - tx) + hAt(gx + 1, gz) * tx) * (1 - tz) + (hAt(gx, gz + 1) * (1 - tx) + hAt(gx + 1, gz + 1) * tx) * tz;
      if (h < .35 || h > 22) continue;
      const x = x0 + fx * step, z = z0 + fz * step;
      if (V.pathDist(x, z) < 1.6 || feet.some(([fx, fz]) => (x - fx) ** 2 + (z - fz) ** 2 < 9)) continue;   // clearings where figures stand
      off.set([x, h - .05, z, .4 + rnd() * .5], n * 4);
      const k = .85 + rnd() * .35;
      col.set([lut[c8[i * 3]] * k * 1.1, lut[c8[i * 3 + 1]] * k * 1.2, lut[c8[i * 3 + 2]] * k * .95], n * 3);
      n++;
    }
    geo.setAttribute('offset', new THREE.InstancedBufferAttribute(off.subarray(0, n * 4), 4));
    geo.setAttribute('tint', new THREE.InstancedBufferAttribute(col.subarray(0, n * 3), 3));
    geo.instanceCount = n;
    const mat = new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = time; sh.uniforms.uWind = wind; sh.uniforms.gustPower = gustPower;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>${WIND}
attribute vec4 offset; attribute vec3 tint; varying vec3 vTint; varying float vTip;`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = vec3(0., 1., 0.);')   // lit like the ground it grows from
        .replace('#include <begin_vertex>', `#include <begin_vertex>
{ float d = distance(offset.xz, cameraPosition.xz), fade = 1. - smoothstep(90., 210., d);
  float s = offset.w * fade; float ang = fract(sin(dot(offset.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.283;
  vec3 p = position * s; p.xz = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * p.xz;
  vec2 w = windAt(offset.xz, .55) * position.y * position.y * s;
  transformed = p + vec3(w.x, -dot(w, w) * .25, w.y) + offset.xyz;
  vTint = tint; vTip = position.y; }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying float vTip;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vTint * mix(.4, 1.1, vTip);');   // dark roots, moonlit tips
    };
    const grass = new THREE.Mesh(geo, mat); grass.frustumCulled = false; grass.receiveShadow = true; grass.userData.noReflect = true; scene.add(grass); V.grassMesh = grass;
    console.info('grass tufts', n);
  }

  /* ------------------------------------------------------------------ grounded figures */
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(.45, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(c);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false });
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const figs = worldSprites.filter(sp => sp.parent === scene);
  for (const sp of figs) {
    const sh = new THREE.Mesh(shadowGeo, shadowMat);
    sh.position.set(sp.position.x, sp.position.y + .06, sp.position.z); sh.renderOrder = FIGURE_ORDER - 1;
    sp.userData.shadow = sh; sp.userData.ph = Math.random() * 6.28; scene.add(sh);
  }
  onFrame.push(t => {
    for (const sp of figs) {
      const u = sp.userData, sh = u.shadow;
      sh.visible = sp.visible;
      const s = sp.scale.x; sh.scale.set(s * .62, 1, s * .3);
      sp.material.rotation = Math.sin(t * .7 + u.ph) * .018;                      // a slow breath: lean...
      sp.scale.y = s * (1 + Math.sin(t * 1.1 + u.ph * 1.7) * .012);              // ...and rise
    }
  });
  console.info('phase 2 life on: wind meshes', [...windMats.keys()].join(','), 'figures', figs.length);
}
