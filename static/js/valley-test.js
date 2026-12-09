/* LOCAL SCENE TEST (/map-test/ only — never built in CI).
   Fills the village and forest with real-world detail, built two ways:
   · Sculta props (tools/scene_test/props.sculta → static/models/test-assets.*): jar terraces, dry-stone walls, wells,
     millstone, sotdae bird poles, lantern poles, firewood, chili mats, persimmon trees, an ox cart; bamboo groves,
     cairns, a ruined stone pagoda, spirit-mushroom rings, fallen logs, rising sky lanterns.
*/
export default async function extras(V) {
  const { THREE, scene, KIT, loadKit, rand, onFrame, BOARD, WS } = V;
  // this module lays props out in design units, like valley.js's placeD(); these wrappers spread them to the world
  const ground = (x, z) => V.ground(x * WS, z * WS), place = (n, x, z, o) => V.place(n, x * WS, z * WS, o);
  const nearPlace = (x, z, r) => V.nearPlace(x * WS, z * WS, r), pathDist = (x, z) => V.pathDist(x * WS, z * WS), riverDist = (x, z) => V.riverDist(x * WS, z * WS);
  const PATHS = V.PATHS.map(p => p.map(([x, z]) => [x / WS, z / WS]));
  Object.assign(KIT, await loadKit('test-assets'));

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
    geo.computeVertexNormals(); geo.computeBoundingSphere();
    const m = V.terrainMesh; m.geometry.dispose(); m.geometry = geo; m.material.flatShading = false; m.material.needsUpdate = true;
  }
  const R = (() => { let s = 99173; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const local = (x, z, rot, lx, lz) => [x + lx * Math.cos(rot) + lz * Math.sin(rot), z - lx * Math.sin(rot) + lz * Math.cos(rot)];
  const placed = [];
  const free = (x, z, r) => placed.every(([px, pz, pr]) => Math.hypot(x - px, z - pz) > r + pr);
  const tally = {};
  // soft additive halo on anything with a glow layer: lanterns, spirit mushrooms, fungus, persimmons
  const haloTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const HALO = { lantern_pole: ['#ff8a4a', 3.2], mushrooms: ['#59ffd8', 5.5], fallen_log: ['#ffd27a', 4], persimmon: ['#ff9a3a', 4.5], sky_lantern: ['#ffc070', 2.6] };
  const halo = (g, name) => { const h = HALO[name], k = KIT[name]; if (!h || !k.glow) return g; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: h[0], transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); sp.position.copy(k.glow.boundingSphere.center); sp.scale.setScalar(h[1]); g.add(sp); return g; };
  const PS = 1.7;   // diorama exaggeration: true-scale props vanish next to the 8-unit houses
  const put = (name, x, z, o = {}, r = 2) => { r *= PS * .8; if (!free(x, z, r)) { tally[name + ' (skipped)'] = (tally[name + ' (skipped)'] || 0) + 1; return null; } placed.push([x, z, r]); tally[name] = (tally[name] || 0) + 1; return halo(place(name, x, z, { ...o, s: (o.s || 1) * PS }), name); };

  /* ---------------- village: life around the houses */
  const HOUSES = [['house_tiled', 8, 15, .2, 1.05], ['house_thatch', -2, 12, -.3, 1], ['house_thatch', -6, 18, .5, .85], ['house_tiled', 18, 9, 0, .85], ['house_thatch', 17, 22, .6, .95],
    ['house_thatch', 26, 10, -.4, .9], ['house_tiled', -8, 25, .3, .85], ['house_thatch', 14, 32, .2, .9], ['house_thatch', 3, 21, -.2, .9], ['house_tiled', 21, 28, .4, .85],
    ['house_thatch', 30, 25, -.3, .85], ['house_thatch', 2, 36, .9, .85], ['house_thatch', -11, 32, .3, .8], ['house_tiled', 12, 20, .1, .8]];
  HOUSES.forEach(([, x, z]) => placed.push([x, z, 2.8]));
  [[26, 17, 3], [8, 9.5, 5], [-7.5, 2.5, 6], [26, 2, 6], [2, 4.5, 3]].forEach(p => placed.push(p));   // forge, hall, pavilion, school, gate
  HOUSES.forEach(([nm, x, z, r], i) => {
    const tiled = nm === 'house_tiled';
    const tryPut = (name, lx, lz, rr, s = .8, rad = 1.6) => { const [px, pz] = local(x, z, r, lx, lz); if (pathDist(px, pz) > 1.6 && riverDist(px, pz) > 5) put(name, px, pz, { rot: r + rr, s }, rad); };
    if (tiled) tryPut('jangdokdae', 0, -6.6, 0, .75, 2.1);
    else tryPut('firewood', -5.2, .5, Math.PI / 2, .8, 1);
    if (i % 3 === 0) tryPut('chili_mat', 1.5, 6.2, .2, .9, 1.3);
    if (i % 4 === 1) tryPut('persimmon', 5.6, -3.2, R() * 6, .9, 1.6);
  });
  put('well', 11.5, 27.5, { s: .75 }, 1.2); put('well', 15.5, 16, { s: .7, rot: .5 }, 1.2);
  put('millstone', 29.5, 20.5, { s: .8 }, 1.2);
  put('ox_cart', 23, 35, { rot: -.8, s: .75 }, 2.4);
  put('sotdae', -8.2, 31.8, { s: .85 }, 1); put('sotdae', 2.2, 31.6, { s: .75, rot: 1.3 }, 1);
  // dry-stone walls lining the lanes inside the village
  for (const path of PATHS) for (let i = 0; i < path.length - 1; i++) {
    const [[ax, az], [bx, bz]] = [path[i], path[i + 1]], L = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax);
    for (let d = 3; d < L - 3; d += 7.4) for (const side of [-1, 1]) {
      const x = ax + (bx - ax) * d / L - Math.sin(ang) * side * 3.1, z = az + (bz - az) * d / L + Math.cos(ang) * side * 3.1;
      if (Math.hypot(x - 10, z - 18) > 27 || ground(x, z) < .6 || riverDist(x, z) < 6) continue;
      put('doldam', x, z, { rot: -ang, s: .85 }, 1.4);
    }
  }
  // lantern poles along the main lanes
  for (const [x, z, r] of [[0, 27.2, 0], [-6, 27.2, 0], [6.5, 31.5, 3.1], [9, 12.5, 1.5], [18, 31, -.6], [24, 38.6, -.7], [5.5, 1.5, 0], [20.5, 14, 1.6]]) put('lantern_pole', x, z, { rot: r, s: 1 }, .8);

  V.lamp(-1, 28.5, '#ff9a55', 22, 18, 4); V.lamp(13, 22, '#ff9a55', 18, 16, 4);

  /* ---------------- forest: groves, cairns, ruins, uncanny lights */
  const forestSpot = (x, z, h0 = 1.4, h1 = 22) => { const h = ground(x, z); return h > h0 && h < h1 && riverDist(x, z) > 6 && pathDist(x, z) > 3 && !nearPlace(x, z, 6); };
  for (const [x, z] of [[-17, 41], [-26, 44], [-14, 10], [30, -2], [36, 6], [-4, 44], [42, 22], [-30, 20], [-46, -6], [-24, -24]]) if (forestSpot(x, z)) put('bamboo', x, z, { rot: R() * 6, s: .9 + R() * .3 }, 2.2);
  put('pagoda', -53, -21, { rot: .4, s: 1.1 }, 2.4);
  for (const [x, z] of [[-45, -36], [-61, -25], [-38, -17], [-70, -14]]) put('mushrooms', x, z, { s: 1.2, rot: R() * 6 }, 1.6);
  for (let k = 0, n = 0; k < 60 && n < 9; k++) { const x = -75 + R() * 50, z = -45 + R() * 40; if (forestSpot(x, z) && put('fallen_log', x, z, { rot: R() * 6, s: .8 }, 2.4)) n++; }
  // cairns along the mountain road to the summit shrine
  { const p = PATHS[1]; for (let i = 1; i < p.length - 1; i++) { const [x, z] = p[i]; put('cairn', x + 2.6, z + 1.2, { s: 1.1 + R() * .4, rot: R() * 6 }, .8); } }
  for (const [x, z] of [[-54, -14], [-49, -31], [-35, -42], [16, -26]]) put('cairn', x, z, { s: 1.3, rot: R() * 6 }, .8);

  // sky lanterns rising over the village and river, looping
  const sky = [];
  for (let i = 0; i < 16; i++) {
    const g = halo(place('sky_lantern', -20 + R() * 50, 0 + R() * 40, { y: 0, s: 1.6 }), 'sky_lantern');
    g.userData = { x: g.position.x, z: g.position.z, ph: R(), sp: .6 + R() * .5 }; sky.push(g);
  }
  onFrame.push(t => { for (const g of sky) { const u = (t * .012 * g.userData.sp + g.userData.ph) % 1; g.position.set(g.userData.x + Math.sin(t * .3 + g.userData.ph * 9) * 1.5 + u * 10, V.ground(g.userData.x, g.userData.z) + 6 + u * 55, g.userData.z - u * 18); g.scale.setScalar(1.6 * Math.min(1, (1 - u) * 6)); } });

  console.info('scene test props', JSON.stringify(tally));

  // more figures now stand in the (wider) valley: draw them a little smaller
  for (const sp of V.worldSprites) { sp.userData.base *= .8; sp.scale.multiplyScalar(.8); }
}
