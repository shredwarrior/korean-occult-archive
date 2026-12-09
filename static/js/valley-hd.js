/* Upgrades the 3D valley for every visitor (loaded by valley.js unless ?classic):
     baked high-definition terrain (tools/bake_terrain.mjs) → valley-look.js (textured ground, new water, HQ render)
     → valley-life.js (wind, grass, grounded figures) → valley-play.js (autofocus, flights, hover, search, minimap, sound).
   Tiers: "full" on desktops; "lite" on phones, tablets, small screens and low-core machines (or ?lite):
     no HQ render pipeline, no reflections, no grass. ?full forces the full tier.
   A governor watches the frame rate on the full tier and steps down (grass off and pixel ratio 1, then the HQ pipeline off)
   rather than letting the map stutter. Each step is guarded, so a failure leaves the classic map working. */

export function pickTier() {
  const Q = new URLSearchParams(location.search);
  if (Q.has('full')) return 'full';
  if (Q.has('lite')) return 'lite';
  const coarse = matchMedia('(pointer: coarse)').matches, small = Math.min(innerWidth, innerHeight) < 700 || innerWidth < 860;
  return coarse || small || (navigator.hardwareConcurrency || 8) <= 4 ? 'lite' : 'full';
}

async function loadTerrain(V) {
  const { THREE } = V;
/* ---------------- baked high-definition terrain (tools/bake_terrain.mjs): one indexed mesh, smooth normals, baked colour */
{
  const base = new URL('../models/', import.meta.url), meta = await (await fetch(new URL('terrain.json', base))).json();
  const buf = await (await fetch(new URL('terrain.bin', base))).arrayBuffer(), { nx, nz, step, x0, z0, hmin, hmax } = meta, N = nx * nz;
  const q = new Uint16Array(buf, 0, N), c8 = new Uint8Array(buf, N * 2, N * 3), pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = x0 + (i % nx) * step; pos[i * 3 + 1] = hmin + q[i] / 65535 * (hmax - hmin); pos[i * 3 + 2] = z0 + Math.floor(i / nx) * step; }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6); let k = 0;
  for (let z = 0; z < nz - 1; z++) for (let x = 0; x < nx - 1; x++) { const a = z * nx + x, b = a + 1, c = a + nx, d = c + 1; idx.set([a, c, b, b, c, d], k); k += 6; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const lut = Float32Array.from({ length: 256 }, (_, v) => (v /= 255, v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
  geo.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(c8, v => lut[v]), 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  if (buf.byteLength >= N * 9) geo.setAttribute('splat', new THREE.BufferAttribute(new Uint8Array(buf, N * 5, N * 4), 4, true));   // rock, path, mud, forest floor
  geo.computeVertexNormals(); geo.computeBoundingSphere();
  V.terrainData = { q, c8, splat: buf.byteLength >= N * 9 ? new Uint8Array(buf, N * 5, N * 4) : null, nx, nz, step, x0, z0, hmin, hmax };
  const m = V.terrainMesh; m.geometry.dispose(); m.geometry = geo; m.material.flatShading = false; m.material.needsUpdate = true;
}
}

export async function upgrade(V) {
  const tier = V.tier = pickTier(), lite = tier === 'lite', Q = new URLSearchParams(location.search), v = new URL(import.meta.url).search;
  const step = async (name, f) => { try { await f(); } catch (err) { console.warn(`valley upgrade: ${name} skipped`, err); } };
  await step('terrain', () => loadTerrain(V));
  await step('look', async () => { const { applyLook } = await import('./valley-look.js' + v); await applyLook(V, { lite }); });
  if (!Q.has('nolife')) await step('life', async () => { const { applyLife } = await import('./valley-life.js' + v); await applyLife(V, { lite }); });
  if (!Q.has('noplay')) await step('play', async () => { const { applyPlay } = await import('./valley-play.js' + v); await applyPlay(V, { lite }); });
  if (!lite && !Q.has('shot')) governor(V);
  console.info('valley tier', tier);
}

function governor(V) {
  let level = 0, t0 = 0, n = 0, start = performance.now();
  V.onFrame.push(() => {
    const now = performance.now();
    if (now - start < 5000 || level >= 2) return;                      // let loading settle first
    if (!t0) { t0 = now; n = 0; return; }
    n++;
    if (now - t0 < 3000) return;
    const ms = (now - t0) / n; t0 = now; n = 0;
    if (ms < 34) return;                                                 // ~30 fps or better: keep everything
    level++;
    if (level === 1) { if (V.grassMesh) V.grassMesh.visible = false; V.renderer.setPixelRatio(1); dispatchEvent(new Event('resize')); V.resize?.(); }
    if (level === 2) V.dropHQ?.();
    console.info('valley governor: stepped down to', level, `(${ms.toFixed(1)} ms/frame)`);
  });
}
