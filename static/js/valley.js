/* The Valley of the Unseen — a tilted diorama of the folklore map (three.js).
   The valley sits on a cut board like a museum model: mountains to the north, a village on the
   plain, a river past the magistrate's pavilion to the western sea, the road to Jeoseung in the west.
   Buildings, trees and props are modelled in Blender (tools/blender/valley_assets.py) and loaded
   from /models/valley-assets.{json,bin}. Each archive entry is a light in the place its tales belong. */
import * as THREE from '/vendor/three.module.min.js';
import { ENTITIES, JOURNEYS, UI, P, PLACE_NAMES, REGION_NAMES } from './valley-data.js';
const tr = (k, v = {}) => (UI[k] || k).replace(/{(\w+)}/g, (_, x) => v[x]);

const $ = s => document.querySelector(s);
const host = $('#map-canvas'), labelsEl = $('#map-labels'), card = $('#map-card'), loading = $('#map-loading');
const byId = new Map(ENTITIES.map(e => [e.id, e]));
const V = {};
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* World scale: everything below is laid out in design units and spread by WS, so the figures have room;
   buildings, props and figures keep their size. Use D(x, z) for any design-unit spot. */
const WS = 1.4;
/* ------------------------------------------------------------ placements */
/* [x, z, place, layer, depth] — layer: surface | water | under | sky (see content/map-plan.md) */
const PLACES = {
  bulgae: [null, null, 'In the sky — chasing the sun and moon', 'sky'],
  yoseong: [null, null, 'The eastern sky — a broom star', 'sky'],
  sansin: [0, -66, 'Sansingak shrine on the summit', 'surface'],
  jangsanbeom: [-40, -50, 'Granite ridge, west peak', 'surface'],
  changgwi: [-24, -28, 'Pine path below the ridge', 'surface'],
  yeommae: [-50, -28, 'A shuttered hut deep in the northern woods', 'surface'],
  'layered-spirit': [-62, -12, 'An abandoned hamlet in the foothills (fiction)', 'surface'],
  gildal: [62, -6, 'The eastern ridge where the fox was run down', 'surface'],
  yacha: [10, -40, 'Temple gate on the mountain road', 'surface'],
  yeogwi: [20, -18, 'Yeodan altar for the unfed dead, north of town', 'surface'],
  dongti: [-4, -12, 'A foundation cut into the hillside', 'surface'],
  'golden-pig': [36, -50, 'A cave deep under the east peak', 'under', 9],
  agwi: [10, -46, 'The hungry-ghost realm beneath the temple', 'under', 12],
  mugo: [8, 9, 'Buried beneath the magistrate’s hall', 'under', 2.5],
  jine: [56, 50, 'A cave in the sea cliff above the shore', 'under', 4],
  imugi: [46, -22, 'The bed of the mountain lake', 'water'],
  'mul-gwisin': [-16, 41, 'A deep whirlpool in the river', 'water'],
  'human-pillar': [-19, 30, 'Sealed in the bridge pier, under the river', 'water'],
  arang: [-6, 3, 'Yeongnamnu pavilion on the riverbank', 'surface'],
  yeongno: [-6, 50, 'The riverbank where the hunter waited', 'surface'],
  dokkaebi: [-42, 4, 'The reed marsh across the river', 'surface'],
  haetae: [2, 5, 'Stone guardians at the magistrate’s gate', 'surface'],
  seongju: [8, 15, 'The ridge beam of the head house', 'surface'],
  bujeok: [-2, 12, 'The shaman’s house', 'surface'],
  myeongdu: [-6, 18, 'The shaman’s inner shrine', 'surface'],
  godok: [18, 9, 'A sealed storehouse', 'surface'],
  yagwangi: [26, 10, 'A doorstep on New Year’s night', 'surface'],
  'dalgyal-gwisin': [26, 2, 'The old schoolhouse', 'surface'],
  bulgasari: [27, 18, 'The village forge', 'surface'],
  samsin: [17, 22, 'A birthing room', 'surface'],
  sangmun: [-8, 25, 'A house of mourning', 'surface'],
  sonnim: [8, 26, 'The village square', 'surface'],
  geumjul: [-1, 31, 'The village gate', 'surface'],
  yeoksin: [14, 32, 'A gate hung with Cheoyong’s face', 'surface'],
  'cheonyeo-gwisin': [-38, 22, 'Seonangdang tree at the west-road crossroads', 'surface'],
  sal: [-30, 40, 'Crossroads on the west road', 'surface'],
  gaekgwi: [-54, 30, 'The west road, far from home', 'surface'],
  pungsu: [34, 36, 'Grave hill — a myeongdang', 'surface'],
  gumiho: [44, 40, 'Among the graves on the hill', 'surface'],
  ssitgimgut: [38, 58, 'A shore hamlet on the western sea', 'surface'],
  'jeoseung-saja': [-78, 30, 'The gate on the road to Jeoseung', 'surface'],
  bari: [-90, 46, 'The western road beyond the gate', 'surface']
};
for (const p of Object.values(PLACES)) if (p[0] !== null) { p[0] *= WS; p[1] *= WS; }
const REGIONS = [
  [0, -52, 'Mountain of Voices', '목소리의 산'],
  [8, 16, 'Valley Village', '골마을'],
  [46, -14, 'Lake of the Waiting Serpent', '이무기 못'],
  [-16, 46, 'River of Testimony', '증언의 강'],
  [10, 80, 'The Western Sea', '서해'],
  [-82, 38, 'Road to Jeoseung', '저승길'],
  [-44, -2, 'Reed Marsh', '갈대밭'],
  [38, 30, 'Grave Hill', '묘지 언덕']
];
for (const r of REGIONS) { r[0] *= WS; r[1] *= WS; }
/* Roads worn into the land: village → west road → Jeoseung, the mountain road, the grave and shore paths */
const PATHS = [
  [[2, 30], [-10, 30], [-27, 30], [-38, 25], [-54, 30], [-66, 31], [-78, 30], [-90, 44], [-104, 52]],
  [[4, 4], [3, -8], [8, -22], [10, -38], [6, -52], [1, -63]],
  [[18, 28], [28, 32], [34, 37]],
  [[14, 33], [24, 42], [34, 51]],
  [[-30, 30], [-30, 40], [-24, 52]],
  [[20, 8], [20, -16]]
];
for (const path of PATHS) for (const pt of path) { pt[0] *= WS; pt[1] *= WS; }
/* The model board: everything outside is cut away */
const BOARD = { x0: -120 * WS, x1: 120 * WS, z0: -100 * WS, z1: 96 * WS, base: -24 };

/* ------------------------------------------------------------- terrain */
const RIVER = [[46, -22], [28, -8], [-14, -2], [-20, 18], [-18, 34], [-12, 48], [-4, 72]].map(([x, z]) => [x * WS, z * WS]);
function hash2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) { let f = 0, a = .5, s = 1; for (let i = 0; i < 5; i++) { f += a * vnoise(x * s, y * s); s *= 2.03; a *= .5; } return f; }
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const peak = (x, z, px, pz, h, r) => h * Math.exp(-((x - px) ** 2 + (z - pz) ** 2) / r);
function segDist(px, pz, [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
const polyDist = (x, z, pts) => { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segDist(x, z, pts[i], pts[i + 1])); return d; };
const riverDist = (x, z) => polyDist(x, z, RIVER);
const pathDist = (x, z) => { let d = 1e9; for (const p of PATHS) d = Math.min(d, polyDist(x, z, p)); return d; };
function H(wx, wz) {
  const x = wx / WS, z = wz / WS;
  let h = 2.5 + fbm(x * .018 + 3, z * .018) * 7;
  const north = sstep(-8, -58, z);
  h += north * (12 + fbm(x * .035 + 9, z * .035 - 4) * 20);
  h += peak(x, z, 0, -68, 30, 260) + peak(x, z, -40, -52, 24, 300) + peak(x, z, 36, -56, 20, 320);
  h += peak(x, z, -72, -36, 14, 500) + peak(x, z, 74, -38, 16, 500);
  const rim = sstep(78, 140, Math.abs(x)) * (1 - sstep(20, 60, z)) * (26 + fbm(x * .03, z * .03) * 20);
  h += Math.abs(x) > 0 && !(x < 0 && z > 14 && z < 56) ? rim : rim * .25;
  h += peak(x, z, 36, 36, 7, 180);               // grave hill
  h += peak(x, z, -60, -10, 6, 300);             // hamlet rise
  const v = 1 - sstep(16, 30, Math.hypot(x - 8, z - 12));
  h = lerp(h, 2.4 + fbm(x * .05, z * .05) * .8, v * .9); // village plain
  const marsh = 1 - sstep(8, 18, Math.hypot(x + 42, z - 4));
  h = lerp(h, .55, marsh * .9);
  const dr = riverDist(wx, wz);
  h = lerp(h, -1.8, 1 - sstep(2.2, 8.5, dr));
  h = lerp(h, -3.5, 1 - sstep(8, 17, Math.hypot(wx - 46 * WS, wz + 22 * WS)));
  const shore = 60 + 5 * Math.sin(x * .06) + 3 * Math.sin(x * .13 + 1);
  h = lerp(h, -6, sstep(shore - 6, shore + 12, z));
  return h;
}
const ground = (x, z) => Math.max(H(x, z), 0);
const onBoard = (x, z, m = 0) => x > BOARD.x0 + m && x < BOARD.x1 - m && z > BOARD.z0 + m && z < BOARD.z1 - m;

/* ------------------------------------------------------------- renderer */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
} catch (err) {
  loading.innerHTML = `<div class="container"><p>${tr('noWebgl')}</p><p><a class="btn" href="${P}/archive/">${tr('browseArchive')}</a></p></div>`;
  throw err;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.55;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.append(renderer.domElement);

const scene = new THREE.Scene();
const BG = new THREE.Color('#07090d');
scene.background = BG;
scene.fog = new THREE.FogExp2(BG, .0008);
const FOV = 28;
const camera = new THREE.PerspectiveCamera(FOV, 1, .5, 3000);
const MOON_DIR = new THREE.Vector3(-.42, .62, -1).normalize();   // light comes from the moon over the north-west peaks

/* ---------------------------------------------------- Blender asset kit */
const SRGB = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
async function loadKit(base = 'valley-assets') {
  const v = new URL(import.meta.url).search;
  const [meta, buf] = await Promise.all([
    fetch(new URL(`../models/${base}.json` + v, import.meta.url)).then(r => r.json()),
    fetch(new URL(`../models/${base}.bin` + v, import.meta.url)).then(r => r.arrayBuffer())
  ]);
  const n = meta.vertices, nOff = n * 12, cOff = nOff + n * 3 + ((4 - (n * 3) % 4) % 4);
  const P = new Float32Array(buf, 0, n * 3), N = new Int8Array(buf, nOff, n * 3), C = new Uint8Array(buf, cOff, n * 3);
  const geo = ([s, c]) => {
    const g = new THREE.BufferGeometry(), col = new Float32Array(c * 3);
    for (let i = 0; i < c * 3; i++) col[i] = SRGB[C[s * 3 + i]];
    g.setAttribute('position', new THREE.BufferAttribute(P.slice(s * 3, (s + c) * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N.slice(s * 3, (s + c) * 3), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere(); return g;
  };
  const kit = {};
  for (const [k, a] of Object.entries(meta.assets)) kit[k] = { main: a.main && geo(a.main), glow: a.glow && geo(a.glow), size: a.size, clip: meta.animation?.[k] };
  return kit;
}
performance.mark("valley:start");
let KIT;
try { KIT = await loadKit(); }
catch (err) {
  loading.innerHTML = `<div class="container"><p>${tr('modelsFailed')}</p><p><a class="btn" href="${P}/archive/">${tr('browseArchive')}</a></p></div>`;
  throw err;
}
const kitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, metalness: 0 });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const unlitMat = new THREE.MeshStandardMaterial({ color: '#2b251d', roughness: 1 });
const kitMeshes = [];
/* Set a model on the land: its base sinks to the lowest ground under its footprint so it never floats */
const placeD = (name, x, z, o) => place(name, x * WS, z * WS, o);
function place(name, x, z, { rot = 0, s = 1, y = null, lit = true, parent = scene, sink = .08 } = {}) {
  const k = KIT[name]; if (!k) { console.warn('missing asset', name); return new THREE.Group(); }
  const g = new THREE.Group();
  if (y === null) {
    const r = Math.max(k.size[0], k.size[2]) * s * .42;
    y = Math.min(...[[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([dx, dz]) => ground(x + dx, z + dz))) - sink;
  }
  g.position.set(x, y, z); g.rotation.y = rot; g.scale.setScalar(s);
  if (k.main) { const m = new THREE.Mesh(k.main, kitMat); m.castShadow = m.receiveShadow = true; g.add(m); kitMeshes.push(m); }
  if (k.glow) g.add(new THREE.Mesh(k.glow, lit ? glowMat : unlitMat));
  parent.add(g); return g;
}

/* ---------------------------------------------------------- moon & light */
function radialTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const glowTex = radialTexture([[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.55)'], [.6, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]);
/* In a diorama the sky hangs over the model: the moon rises behind the northern peaks, the broom star to its east */
const MOON_POS = new THREE.Vector3(-34 * WS, 44, -84 * WS);
const moonGroup = new THREE.Group(); moonGroup.position.copy(MOON_POS); scene.add(moonGroup);
const moon = new THREE.Mesh(new THREE.CircleGeometry(8, 48), new THREE.MeshBasicMaterial({ color: '#f3ead2', fog: false }));
moonGroup.add(moon);
const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#9fb6d6', transparent: true, opacity: .55, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
moonGlow.scale.setScalar(60); moonGroup.add(moonGlow);
const dog = new THREE.Mesh(new THREE.CircleGeometry(8.4, 48), new THREE.MeshBasicMaterial({ color: '#05070a', fog: false }));
dog.position.z = .05; moonGroup.add(dog);
// Bulgae itself: the painted fire dog leaps across the moon just ahead of its bite
const fireDog = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false }));
{ const e = ENTITIES.find(x => x.id === 'bulgae'); if (e?.sprite) { const tx = new THREE.TextureLoader().load(e.sprite); tx.colorSpace = THREE.SRGBColorSpace; fireDog.material.map = tx; } else fireDog.visible = false; }
fireDog.position.z = .3; moonGroup.add(fireDog);
const COMET_POS = new THREE.Vector3(66 * WS, 46, -86 * WS);
{
  const c = document.createElement('canvas'); c.width = 512; c.height = 64;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0, 'rgba(160,220,255,0)'); g.addColorStop(.75, 'rgba(180,230,255,.35)'); g.addColorStop(.97, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.moveTo(0, 32); x.quadraticCurveTo(400, 6, 506, 30); x.quadraticCurveTo(400, 58, 0, 32); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const comet = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, rotation: -.45 }));
  comet.position.copy(COMET_POS); comet.scale.set(70, 9, 1); scene.add(comet);
}

scene.add(new THREE.HemisphereLight('#8aa6c8', '#1a2016', 1.15));
const moonLight = new THREE.DirectionalLight('#c6d6ff', 2.6);
moonLight.position.copy(MOON_DIR).multiplyScalar(220);
moonLight.castShadow = true;
Object.assign(moonLight.shadow.camera, { left: -210, right: 210, top: 210, bottom: -210, near: 20, far: 720 });
moonLight.shadow.mapSize.set(4096, 4096);
moonLight.shadow.bias = -.0004; moonLight.shadow.normalBias = .06;
scene.add(moonLight, moonLight.target);
function lamp(x, z, color, intensity, dist, y = 4) { x *= WS; z *= WS; const l = new THREE.PointLight(color, intensity, dist, 1.4); l.position.set(x, ground(x, z) + y, z); scene.add(l); return l; }

/* ------------------------------------------------------------- terrain */
let terrainMesh; const forestMeshes = []; const skirtMats = [];
const C = k => new THREE.Color(k);
{
  const W = BOARD.x1 - BOARD.x0, D = BOARD.z1 - BOARD.z0;
  const geo = new THREE.PlaneGeometry(W, D, Math.round(W / 1.2), Math.round(D / 1.2)); geo.rotateX(-Math.PI / 2); geo.translate((BOARD.x0 + BOARD.x1) / 2, 0, (BOARD.z0 + BOARD.z1) / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const sand = C('#6f6649'), grass = C('#3f5b36'), forest = C('#26402b'), rock = C('#5f665f'), snow = C('#8d958e'), bed = C('#1f2d31'), reed = C('#57603a'), road = C('#6e5f45'), paddyA = C('#4d6236'), paddyB = C('#6a6a3c'), bund = C('#3a3a26'), moss = C('#33502f');
  const tmp = new THREE.Color(), NX = Math.round(W / 1.2) + 1, NZ = Math.round(D / 1.2) + 1, hs = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) hs[i] = H(pos.getX(i), pos.getZ(i));   // heights once; slopes come from neighbours
  const hAt = (ix, iz) => hs[clamp(iz, 0, NZ - 1) * NX + clamp(ix, 0, NX - 1)];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = hs[i], ix = i % NX, iz = Math.floor(i / NX);
    pos.setY(i, h);
    const slope = Math.hypot(hAt(ix + 1, iz) - hAt(ix - 1, iz), hAt(ix, iz + 1) - hAt(ix, iz - 1)) / 2;
    const n = fbm(x * .08, z * .08);
    const vd = Math.hypot(x / WS - 8, z / WS - 12);
    if (h < -.2) tmp.copy(bed);
    else if (h < 1) tmp.copy(sand).lerp(moss, n * .3);
    else if (h > 38) tmp.copy(snow).lerp(rock, n * .5);
    else if (slope > .9 || h > 28) tmp.copy(rock).lerp(forest, n * .3);
    else if (h > 6) tmp.copy(forest).lerp(grass, n * .5);
    else if (vd > 15 && vd < 31 && z > -4 && h < 4.5 && riverDist(x, z) > 9) {     // paddy fields round the village
      const cx = Math.floor(x / 5.5 + fbm(z * .1, 3) * .6), cz = Math.floor(z / 4.5);
      tmp.copy((cx + cz) % 2 ? paddyA : paddyB).lerp(grass, n * .2);
      if ((x / 5.5 + fbm(z * .1, 3) * .6) % 1 < .1 || (z / 4.5) % 1 < .12) tmp.copy(bund);
    } else tmp.copy(grass).lerp(moss, n * .4);
    if (Math.hypot(x / WS + 42, z / WS - 4) < 14 && h > .3) tmp.lerp(reed, .7);
    const pd = h > 26 ? 9 : pathDist(x, z);
    if (pd < 1.6 && h > .2) tmp.lerp(road, (1 - sstep(.6, 1.6, pd)) * .85);
    tmp.multiplyScalar(.85 + n * .3);
    col.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  terrainMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, metalness: 0, flatShading: true, transparent: true, opacity: 1, side: THREE.DoubleSide }));
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);
}

/* The cut edges of the board: earth strata below the land, a glass-like wall of sea where the board meets water */
{
  const STRATA = [[1.2, C('#2f241b')], [5, C('#5c4330')], [9, C('#6f5536')], [15, C('#47423d')], [99, C('#25242a')]];
  const strataAt = (depth, x) => { const j = depth + Math.sin(x * .21) * .8 + Math.sin(x * .07 + 2) * 1.4; return (STRATA.find(([d]) => j < d) || STRATA.at(-1))[1]; };
  const edges = [
    { n: BOARD.x1 - BOARD.x0, p: t => [BOARD.x0 + t, BOARD.z1], out: [0, 1] },
    { n: BOARD.x1 - BOARD.x0, p: t => [BOARD.x1 - t, BOARD.z0], out: [0, -1] },
    { n: BOARD.z1 - BOARD.z0, p: t => [BOARD.x0, BOARD.z0 + t], out: [-1, 0] },
    { n: BOARD.z1 - BOARD.z0, p: t => [BOARD.x1, BOARD.z1 - t], out: [1, 0] }
  ];
  const ROWS = 14, earth = [], earthC = [], water = [];
  for (const e of edges) {
    for (let i = 0; i < e.n; i++) {
      const [ax, az] = e.p(i), [bx, bz] = e.p(i + 1), ha = H(ax, az), hb = H(bx, bz);
      for (let r = 0; r < ROWS; r++) {   // a column of quads from the land surface down to the base
        const f0 = r / ROWS, f1 = (r + 1) / ROWS;
        const ya0 = lerp(ha, BOARD.base, f0), ya1 = lerp(ha, BOARD.base, f1), yb0 = lerp(hb, BOARD.base, f0), yb1 = lerp(hb, BOARD.base, f1);
        const quad = [[ax, ya0, az], [ax, ya1, az], [bx, yb1, bz], [ax, ya0, az], [bx, yb1, bz], [bx, yb0, bz]];
        for (const [x, y, z] of quad) {
          earth.push(x, y, z);
          const c = strataAt((x === ax && z === az ? ha : hb) - y, x + z);
          const sh = .82 + hash2(Math.floor(x), Math.floor(y * 2)) * .3;
          earthC.push(c.r * sh, c.g * sh, c.b * sh);
        }
      }
      if (ha < 0 || hb < 0) {   // water standing above the sunken land at this edge
        const wa = Math.min(ha, 0), wb = Math.min(hb, 0);
        water.push(ax, 0, az, ax, wa, az, bx, wb, bz, ax, 0, az, bx, wb, bz, bx, 0, bz);
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(earth, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(earthC, 3)); g.computeVertexNormals();
  const em = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, flatShading: true, side: THREE.DoubleSide, transparent: true }); skirtMats.push(em);
  scene.add(new THREE.Mesh(g, em));
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(water, 3)); wg.computeVertexNormals();
  scene.add(new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: '#1d4d5e', roughness: .2, transparent: true, opacity: .62, side: THREE.DoubleSide, emissive: '#0b2630' })));
  // the lacquered plinth the model stands on, with a brass rule and a name plate
  const W = BOARD.x1 - BOARD.x0 + 8, D = BOARD.z1 - BOARD.z0 + 8, cx = (BOARD.x0 + BOARD.x1) / 2, cz = (BOARD.z0 + BOARD.z1) / 2;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W, 5, D), new THREE.MeshStandardMaterial({ color: '#160f0c', roughness: .45, metalness: .1 }));
  plinth.position.set(cx, BOARD.base - 2.5, cz); plinth.receiveShadow = true; scene.add(plinth);
  const brass = new THREE.Mesh(new THREE.BoxGeometry(W + .4, .35, D + .4), new THREE.MeshStandardMaterial({ color: '#8a6a2e', roughness: .35, metalness: .8 }));
  brass.position.set(cx, BOARD.base - .4, cz); scene.add(brass);
  const pc = document.createElement('canvas'); pc.width = 1024; pc.height = 128;
  const px = pc.getContext('2d'); px.fillStyle = '#7d5f27'; px.fillRect(0, 0, 1024, 128); px.strokeStyle = '#3a2a10'; px.lineWidth = 6; px.strokeRect(8, 8, 1008, 112);
  px.fillStyle = '#1c1408'; px.font = '600 46px Georgia, serif'; px.textAlign = 'center'; px.fillText('THE VALLEY OF THE UNSEEN  ·  보이지 않는 골짜기', 512, 80);
  const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(40, 5), new THREE.MeshStandardMaterial({ map: pt, roughness: .4, metalness: .6 }));
  plate.position.set(cx, BOARD.base - 2.5, BOARD.z1 + 4.05); scene.add(plate);
}

/* Water */
const waterMat = new THREE.ShaderMaterial({
  transparent: true, fog: true,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, moonDir: { value: MOON_DIR }, eclipse: { value: 0 }, rain: { value: 0 }, alpha: { value: .9 } }]),
  vertexShader: `#include <common>
#include <fog_pars_vertex>
varying vec3 vW;
void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
  fragmentShader: `#include <common>
#include <fog_pars_fragment>
uniform float time, rain; uniform vec3 moonDir; uniform float eclipse; uniform float alpha; varying vec3 vW;
void main(){
  vec2 p = vW.xz; float t = time;
  vec3 n = normalize(vec3(sin(p.x*.32+t*1.1)*.07 + sin(p.y*.21-t*.7)*.05 + sin((p.x+p.y)*.9+t*1.9)*.025, 1., cos(p.y*.29+t*.9)*.07 + cos(p.x*.17-t*.6)*.05 + cos((p.x-p.y)*.8-t*1.6)*.025));
  vec3 v = normalize(cameraPosition - vW); vec3 r = reflect(-v, n);
  float spec = pow(max(dot(r, moonDir), 0.), 900.) * 1.6 * (1. - eclipse);
  float glit = pow(max(dot(r, moonDir), 0.), 90.) * .07 * (1. - eclipse);
  float fres = pow(1. - max(dot(n, v), 0.), 3.);
  vec3 c = mix(vec3(.012,.04,.055), vec3(.06,.12,.16), fres) + vec3(1.,.93,.78) * (spec + glit);
  if (rain > .01) {
    vec2 cell = p * 1.15;
    float phase = fract(sin(dot(floor(cell),vec2(14.32,83.57)))*278.14 + t*1.88);
    float ripple = abs(length(fract(cell)-.5) - phase*.46);
    c += vec3(.18,.32,.42) * rain * (1.-phase) * (1.-smoothstep(0.,.043,ripple));
  }
  gl_FragColor = vec4(c, alpha);
#include <fog_fragment>
}`
});
{
  const w = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.x1 - BOARD.x0, BOARD.z1 - BOARD.z0), waterMat);
  w.rotation.x = -Math.PI / 2; w.position.set((BOARD.x0 + BOARD.x1) / 2, 0, (BOARD.z0 + BOARD.z1) / 2); scene.add(w);
}

/* ------------------------------------------- forest, rocks and reeds (instanced Blender models) */
const rand = (() => { let s = 20261202; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const nearPlace = (x, z, r) => Object.values(PLACES).some(([px, pz]) => px !== null && Math.hypot(x - px, z - pz) < r);
/* Trees keep a little room round each other (a coarse spatial hash), so groves read as groves instead of a solid mat */
const occ = new Map(), cellOf = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
const roomy = (x, z, r) => { const cx = Math.floor(x / 4), cz = Math.floor(z / 4); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [px, pz, pr] of occ.get(`${cx + i},${cz + j}`) || []) if (Math.hypot(x - px, z - pz) < r + pr) return false; return true; };
const claim = (x, z, r) => { const k = cellOf(x, z); if (!occ.has(k)) occ.set(k, []); occ.get(k).push([x, z, r]); };
function scatter(names, N, accept, scaleFn, tint, gap = 0) {
  const meshes = names.map(nm => { const m = new THREE.InstancedMesh(KIT[nm].main, kitMat, N); m.castShadow = true; m.receiveShadow = true; m.count = 0; scene.add(m); return m; });
  const d = new THREE.Object3D(), c = new THREE.Color();
  for (let tries = 0, k = 0; tries < N * 10 && k < N; tries++) {
    const x = lerp(BOARD.x0 + 2, BOARD.x1 - 2, rand()), z = lerp(BOARD.z0 + 2, BOARD.z1 - 2, rand()), h = H(x, z);
    if (!accept(x, z, h, x / WS, z / WS)) continue;
    const s = scaleFn();
    if (gap) { if (!roomy(x, z, gap * s)) continue; claim(x, z, gap * s); }
    const m = meshes[Math.floor(rand() * meshes.length)];
    d.position.set(x, h - .15, z); d.rotation.set(0, rand() * 6.28, 0); d.scale.set(s, s * (.9 + rand() * .3), s); d.updateMatrix();
    m.setMatrixAt(m.count, d.matrix); tint(c); m.setColorAt(m.count, c); m.count++; k++;
  }
  meshes.forEach(m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  return meshes;
}
// shared rules: keep the village, marsh, river, roads and every story's spot open so the figures stand in clearings
const open = (x, z, X, Z) => Math.hypot(X - 8, Z - 12) < 30 || riverDist(x, z) < 6 || nearPlace(x, z, 14) || Math.hypot(X + 42, Z - 4) < 15 || pathDist(x, z) < 2.8;
const temple = PATHS[1];
// red pines own the mountains, in dense stands with gaps
forestMeshes.push(...scatter(['pine0', 'pine1', 'pine2'], 1450, (x, z, h, X, Z) => {
  if (h < 5 || h > 34 || open(x, z, X, Z)) return false;
  return fbm(x * .03 + 20, z * .03) > (h > 12 ? .42 : .52);
}, () => .8 + rand() * .7, c => c.setRGB(.75 + rand() * .35, .8 + rand() * .3, .75 + rand() * .3), 1.25));
// oak and zelkova groves on the lower slopes and round the fields
forestMeshes.push(...scatter(['broad0', 'broad1'], 560, (x, z, h, X, Z) => {
  if (h < 1.2 || h > 14 || open(x, z, X, Z) || (Z > 36 && h < 5)) return false;
  return fbm(x * .035 - 7, z * .035 + 3) > .56;
}, () => .8 + rand() * .55, c => c.setRGB(.8 + rand() * .3, .85 + rand() * .25, .75 + rand() * .25), 1.9));
// autumn maples line the temple road and colour the north slopes
forestMeshes.push(...scatter(['maple'], 200, (x, z, h, X, Z) => {
  if (h < 1.5 || h > 26 || open(x, z, X, Z)) return false;
  const td = polyDist(x, z, temple);
  return (td > 3 && td < 16) || (h > 8 && fbm(x * .05 + 40, z * .05) > .66);
}, () => .8 + rand() * .5, c => c.setRGB(.85 + rand() * .2, .8 + rand() * .25, .8 + rand() * .2), 1.3));
// dead trees: the road to Jeoseung, the grave hill, the ruined hamlet
forestMeshes.push(...scatter(['dead0', 'dead1'], 80, (x, z, h, X, Z) => {
  if (h < .8 || open(x, z, X, Z) && !(X < -60)) return false;
  return (X < -58 && Z > 12 && Z < 60 && pathDist(x, z) > 2) || Math.hypot(X - 36, Z - 37) < 13 || Math.hypot(X + 60, Z + 10) < 12;
}, () => .85 + rand() * .5, c => c.setScalar(.75 + rand() * .35), 1.2));
forestMeshes.push(...scatter(['rock0', 'rock1', 'rock2'], 650, (x, z, h) => h > 9 && !nearPlace(x, z, 4), () => .6 + rand() * 1.6, c => c.setScalar(.75 + rand() * .4)));
forestMeshes.push(...scatter(['reeds'], 220, (x, z, h, X, Z) => Math.hypot(X + 42, Z - 4) < 15 && h > .2 && h < 2.5 && !nearPlace(x, z, 3), () => .8 + rand() * .6, c => c.setScalar(.8 + rand() * .3)));

/* ------------------------------------------------------- architecture */
// Valley village: tiled houses for the better-off, thatched houses for the rest
[['house_tiled', 8, 15, .2, 1.05], ['house_thatch', -2, 12, -.3, 1], ['house_thatch', -6, 18, .5, .85], ['house_tiled', 18, 9, 0, .85, false], ['house_thatch', 17, 22, .6, .95],
 ['house_thatch', 26, 10, -.4, .9], ['house_tiled', -8, 25, .3, .85, false], ['house_thatch', 14, 32, .2, .9], ['house_thatch', 3, 21, -.2, .9], ['house_tiled', 21, 28, .4, .85],
 ['house_thatch', 30, 25, -.3, .85], ['house_thatch', 2, 36, .9, .85], ['house_thatch', -11, 32, .3, .8], ['house_tiled', 12, 20, .1, .8]]
  .forEach(([nm, x, z, r, s, lit = rand() > .25]) => placeD(nm, x, z, { rot: r, s, lit }));
placeD('school', 26, 2, { rot: -.2, s: .9, lit: false });
placeD('forge', 26, 17, { rot: -.6, s: 1 });
placeD('pavilion', -7.5, 2.5, { rot: .15, s: .78 });
// magistrate's town: the red arrow gate guarded by two haetae, the hall above Mugo's buried curse
placeD('hongsalmun', 2, 4.5, { s: .85 });
for (const sx of [-1, 1]) placeD('haetae', 2 + sx * 3.6, 6.2, { s: .8, rot: sx * .15 });
placeD('hall', 8, 9.5, { s: .72 });
// the village gate: two pairs of jangseung and the geumjul rope between them
placeD('jangseung', -5.2, 29.4, { s: .9 }); placeD('jangseung', -.8, 29.4, { s: .9 });
{
  const y = ground(-3 * WS, 29 * WS) + 3.2;
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-5.2 * WS, y, 29 * WS), new THREE.Vector3(-3 * WS, y - .8, 29 * WS), new THREE.Vector3(-.8 * WS, y, 29 * WS)]);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, .09, 5), new THREE.MeshStandardMaterial({ color: '#a8915a', roughness: 1 })));
}
placeD('bigtree', -39, 15.5, { s: .75 });                   // seonangdang tree at the crossroads
placeD('bridge', -19, 30, { y: 0 });                          // stone bridge with the sealed pier
placeD('shrine', 0, -66, { s: 1 });                           // sansingak on the summit
placeD('iljumun', 10, -40, { rot: .3, s: .85 });              // the temple gate
placeD('altar', 20, -18, { s: .85 });
for (const [x, z, k] of [[14.5, 4.5, 1.1], [31, 4, 1], [14, -38, 1.2], [-3, -60, 1]]) placeD('ginkgo', x, z, { s: k, rot: x });   // golden ginkgos: landmarks you can find from afar                         // yeodan altar for the unfed dead
placeD('house_thatch', -50, -28, { rot: .7, s: .8, lit: false });   // the shuttered hut in the woods
for (const [x, z, r] of [[-62, -12, .4], [-58, -6, -.6], [-66, -6, 1.2], [-56, -16, .1]]) placeD('ruin', x, z, { rot: r, s: .85 });
for (const [x, z, r] of [[32, 36, .1], [36, 34, -.1], [38, 38, .2], [34, 40, 0], [40, 35, -.2]]) placeD('mound', x, z, { rot: r, s: .72 });
// shore hamlet, boats and the ssitgim-gut banner
[[38, 52, .3], [44, 50, -.2], [32, 50, .6]].forEach(([x, z, r]) => placeD('house_thatch', x, z, { rot: r, s: .8 }));
for (const [x, z, r] of [[36, 66, .4], [42, 68, -.6], [30, 69, 1.1]]) placeD('boat', x, z, { rot: r, y: .05 });
placeD('banner', 38, 58, { rot: .6, s: .9 });
// the gate on the road to Jeoseung, and a line of lanterns leading west
placeD('gate_jeoseung', -78, 30, { rot: Math.PI / 2 + .3, s: 1.1 });
for (let i = 0; i < 7; i++) { const x = (-82 - i * 3) * WS, z = (33 + i * 2) * WS; const l = new THREE.Mesh(new THREE.SphereGeometry(.35, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd9a0' })); l.position.set(x, ground(x, z) + 1.6, z); scene.add(l); }
// dongti: a raw cut in the hillside where a foundation was dug
for (let i = 0; i < 6; i++) placeD(`rock${i % 3}`, -4 + Math.cos(i) * 3, -12 + Math.sin(i) * 2.4, { s: .5, rot: i });

const forgeLight = lamp(26, 17, '#ff7a2e', 70, 30, 3);
lamp(8, 14, '#ffbf73', 45, 40, 6);
lamp(38, 51, '#ffbf73', 26, 24, 4);
lamp(0, -64, '#ff5a3c', 40, 26, 3);
const gateLight = lamp(-80, 32, '#ff3030', 60, 40, 5);

/* ---------------------------------------------------------- spirits */
const spirit = new THREE.Group(); scene.add(spirit);
function particles({ n, center, spread, ySpread = 3, color, size, rise = 0, riseH = 0, add = true }) {
  center = [center[0] * WS, center[1] * WS]; spread *= spread > 100 ? WS : 1;
  const p = new Float32Array(n * 3), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = center[0] + (rand() - .5) * spread, z = center[1] + (rand() - .5) * spread;
    p.set([x, ground(x, z) + .8 + rand() * ySpread, z], i * 3); ph[i] = rand();
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { time: { value: 0 }, col: { value: new THREE.Color(color) }, size: { value: size }, pr: { value: renderer.getPixelRatio() }, rise: { value: rise }, riseH: { value: riseH } },
    vertexShader: `attribute float phase; uniform float time, size, pr, rise, riseH; varying float a;
      void main(){ vec3 p = position; float t = time;
        p.x += sin(t*.5 + phase*6.28)*1.4; p.z += cos(t*.42 + phase*9.)*1.4;
        p.y += sin(t*.8 + phase*12.)*.6 + (riseH > 0. ? mod(t*rise + phase*riseH, riseH) : 0.);
        vec4 mv = modelViewMatrix * vec4(p,1.); gl_PointSize = size * pr * (240. / -mv.z);
        gl_Position = projectionMatrix * mv; a = .45 + .55 * sin(t*2.6 + phase*40.); if (riseH > 0.) a *= 1. - mod(t*rise + phase*riseH, riseH)/riseH; }`,
    fragmentShader: `uniform vec3 col; varying float a; void main(){ float d = length(gl_PointCoord - .5); float g = smoothstep(.5, 0., d); gl_FragColor = vec4(col * (1. + g), g * a); }`
  });
  return new THREE.Points(g, m);
}
const fx = [];
const addFx = (pts, parent = spirit) => { parent.add(pts); fx.push(pts.material); return pts; };
addFx(particles({ n: 220, center: [0, 0], spread: 220, ySpread: 6, color: '#a9d4e6', size: 1.0 }));
addFx(particles({ n: 70, center: [-42, 4], spread: 22, ySpread: 2, color: '#56f0c2', size: 3.0 }));      // dokkaebi fire in the marsh
addFx(particles({ n: 26, center: [54, 18], spread: 14, ySpread: 2, color: '#7fb1ff', size: 2.4 }));      // fox-fire
addFx(particles({ n: 40, center: [-24, -28], spread: 18, ySpread: 3, color: '#dfe8ff', size: 1.5 }));    // the weeping guide's pines
addFx(particles({ n: 50, center: [-84, 36], spread: 20, ySpread: 6, color: '#ff8a7a', size: 1.7 }));     // road to Jeoseung
addFx(particles({ n: 30, center: [-62, -10], spread: 16, ySpread: 4, color: '#b9a4ff', size: 1.7 }));    // the layered spirit's hamlet
addFx(particles({ n: 90, center: [25.4, 17.6], spread: 2, ySpread: .5, color: '#ff8a3a', size: 1.2, rise: 2.2, riseH: 10 }), scene); // forge embers

const mistTex = radialTexture([[0, 'rgba(200,220,230,.55)'], [.5, 'rgba(200,220,230,.18)'], [1, 'rgba(200,220,230,0)']]);
const mists = [];
for (let [x, z, s, c] of [[-20, 10, 60, '#9fb8c8'], [30, -10, 50, '#9fb8c8'], [-84, 34, 50, '#d98a80'], [44, -22, 34, '#a9c8d0'], [0, 62, 80, '#8faabb'], [-42, 4, 34, '#8fe0c0'], [-60, -12, 30, '#b9a4ff']]) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, color: c, transparent: true, opacity: .1, depthWrite: false }));
  x *= WS; z *= WS; sp.position.set(x, ground(x, z) + 3, z); sp.scale.set(s * WS, s * WS * .28, 1); sp.userData = { x, s }; scene.add(sp); mists.push(sp);
}

const SEGS = 26;
const imugi = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#203a33', emissive: '#0d3a30', emissiveIntensity: .6, roughness: .4, metalness: .2 }), SEGS);
scene.add(imugi);

/* The imugi as a real serpent: tools/blender/creatures.py models it straight along +x (snout at 0, tail at L);
   every frame its vertices are bent onto the swimming path, so it coils, surfaces and dives as one body,
   chasing the wish-granting pearl it has not yet won. Falls back to the bead chain above if the kit is missing. */
let swimSerpent = null;
try {
  const CK = await loadKit('creatures'), L = 26, S = 200, up = new THREE.Vector3(0, 1, 0);
  const mk = (geo, mat) => {
    const g = geo.clone(), base = geo.attributes.position.array.slice(), nb = Float32Array.from(geo.attributes.normal.array, v => v / 127);
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nb.length), 3));
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = true; scene.add(m); return { g, base, nb, m };
  };
  const parts = [mk(CK.imugi.main, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .25 })), mk(CK.imugi.glow, glowMat)];
  const pearl = new THREE.Group(); pearl.add(new THREE.Mesh(CK.yeouiju.glow, glowMat)); if (CK.yeouiju.main) pearl.add(new THREE.Mesh(CK.yeouiju.main, kitMat));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#9fe8ff', transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(4); pearl.add(halo); scene.add(pearl);
  const P = Array.from({ length: S + 1 }, () => new THREE.Vector3()), T = P.map(() => new THREE.Vector3()), U = P.map(() => new THREE.Vector3()), Sd = P.map(() => new THREE.Vector3());
  const spine = (u, t, out) => {   // a looping circuit of the mountain lake, surfacing now and then, head raised when it does
    const a = t * .25 - u * 3.5, rr = 7 + Math.sin(a * 2.3) * 1.2, rise = Math.max(0, Math.sin(t * .35));
    const y = -1.1 + rise * .9 * Math.sin(u * 13 + t) + Math.sin(u * 15.6 - t * 2) * .2 + (u < .1 ? rise * (1 - u * 10) * .8 : 0);
    return out.set(46 * WS + Math.cos(a) * rr, y, -22 * WS + Math.sin(a) * rr);
  };
  imugi.count = 0;
  swimSerpent = (t, on) => {
    parts.forEach(p => p.m.visible = on); pearl.visible = on; if (!on) return;
    for (let i = 0; i <= S; i++) spine(i / S, t, P[i]);
    for (let i = 0; i <= S; i++) { T[i].subVectors(P[Math.max(0, i - 1)], P[Math.min(S, i + 1)]).normalize(); Sd[i].crossVectors(T[i], up).normalize(); U[i].crossVectors(Sd[i], T[i]); }
    for (const { g, base, nb } of parts) {
      const pos = g.attributes.position.array, nor = g.attributes.normal.array;
      for (let k = 0; k < base.length; k += 3) {
        const x = base[k], y = base[k + 1], z = base[k + 2], i = Math.max(0, Math.min(S, Math.round(x / L * S)));
        const p = P[i], tt = T[i], uu = U[i], ss = Sd[i], dx = x - i / S * L;     // dx keeps horns and whiskers reaching past the snout
        pos[k] = p.x + tt.x * dx + uu.x * y + ss.x * z; pos[k + 1] = p.y + tt.y * dx + uu.y * y + ss.y * z; pos[k + 2] = p.z + tt.z * dx + uu.z * y + ss.z * z;
        const nx = nb[k], ny = nb[k + 1], nz = nb[k + 2];
        nor[k] = tt.x * nx + uu.x * ny + ss.x * nz; nor[k + 1] = tt.y * nx + uu.y * ny + ss.y * nz; nor[k + 2] = tt.z * nx + uu.z * ny + ss.z * nz;
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    }
    pearl.position.copy(P[0]).addScaledVector(T[0], 2.2); pearl.position.y += 1.2 + Math.sin(t * 2) * .25; pearl.rotation.y = t;
  };
} catch (err) { console.warn('creature models unavailable, using the bead serpent', err); }

/* ------------------------------------------- underground & underwater */
const under = new THREE.Group(); under.visible = false; scene.add(under);
/* Draw order for see-through things: effects (cave shells, glows, marker orbs, beams) are FX_ORDER and never write depth;
   painted figures are FIGURE_ORDER, drawn after them, so no aura can sit on top of a creature, while opaque trees and land
   (which do write depth) still hide a figure standing behind them. */
const FX_ORDER = 1, FIGURE_ORDER = 3;
const rockMat = new THREE.MeshStandardMaterial({ color: '#3a3430', roughness: 1, flatShading: true, transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false });
function mesh(geo, mat, x, y, z, parent = scene) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
function cave(x, z, depth, r, color, mouth) {
  x *= WS; z *= WS; if (mouth) mouth = [mouth[0] * WS, mouth[1] * WS];
  const y = ground(x, z) - depth;
  const shell = mesh(new THREE.SphereGeometry(r, 14, 10), rockMat, x, y, z, under); shell.scale.y = .62; shell.renderOrder = FX_ORDER;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: .85, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  glow.position.set(x, y, z); glow.scale.setScalar(r * 3.2); glow.renderOrder = FX_ORDER; under.add(glow);
  if (mouth) {
    const [mx, mz] = mouth, my = ground(mx, mz);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x, y, z), new THREE.Vector3((x + mx) / 2, (y + my) / 2 - 2, (z + mz) / 2), new THREE.Vector3(mx, my + .5, mz)]);
    mesh(new THREE.TubeGeometry(curve, 30, r * .28, 8), rockMat, 0, 0, 0, under);
    mesh(new THREE.DodecahedronGeometry(r * .45, 0), new THREE.MeshBasicMaterial({ color: '#050505' }), mx, my, mz);
  }
  return y;
}
cave(36, -50, 9, 5, '#e0703f', [36, -40]);
cave(56, 50, 4, 3.4, '#e0703f', [56, 56]);
const hellY = cave(10, -46, 12, 8, '#ff3b2a');
{
  const embers = particles({ n: 60, center: [10, -46], spread: 9, ySpread: 3, color: '#ff6a4a', size: 2 });
  embers.position.y = hellY - ground(10 * WS, -46 * WS) - 1; under.add(embers); fx.push(embers.material);
}
{ // Mugo: a box, bones and a copper figure under the magistrate's floor
  const y = ground(8 * WS, 9 * WS) - 2.5, g = new THREE.Group(); g.position.set(8 * WS - 8, 0, 9 * WS - 9); under.add(g);
  mesh(new THREE.BoxGeometry(1.4, .8, 1), new THREE.MeshStandardMaterial({ color: '#5a3b26' }), 8, y, 9, g);
  for (let i = 0; i < 6; i++) { const bn = mesh(new THREE.CylinderGeometry(.06, .06, .9, 5), new THREE.MeshStandardMaterial({ color: '#e8e4d8' }), 7 + rand() * 2, y - .3, 8 + rand() * 2, g); bn.rotation.set(rand() * 3, rand() * 3, Math.PI / 2); }
  mesh(new THREE.ConeGeometry(.25, .9, 6), new THREE.MeshStandardMaterial({ color: '#b87333', metalness: .6, roughness: .4 }), 9.2, y, 9.6, g);
}
const swirlTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.translate(128, 128);
  x.strokeStyle = 'rgba(200,235,255,.55)';
  for (let k = 0; k < 4; k++) { x.lineWidth = 3 - k * .5; x.beginPath(); for (let a2 = 0; a2 < 12; a2 += .05) { const r2 = 4 + a2 * 9.5; x.lineTo(Math.cos(a2 + k * 1.57) * r2, Math.sin(a2 + k * 1.57) * r2); } x.stroke(); }
  const t2 = new THREE.CanvasTexture(c); t2.colorSpace = THREE.SRGBColorSpace; return t2;
})();
const whirl = new THREE.Mesh(new THREE.CircleGeometry(4.5, 40), new THREE.MeshBasicMaterial({ map: swirlTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
whirl.rotation.x = -Math.PI / 2; whirl.position.set(PLACES['mul-gwisin'][0], .06, PLACES['mul-gwisin'][1]); scene.add(whirl);
const ripples = [];
for (const p of Object.values(PLACES)) if (p[3] === 'water') for (let k = 0; k < 2; k++) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(.9, 1.05, 40), new THREE.MeshBasicMaterial({ color: '#cfe8ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(p[0], .08, p[1]); ring.userData.k = k; scene.add(ring); ripples.push(ring);
}
let xray = false, autoXray = false;   // autoXray: switched on by picking a creature below, so it switches back off on its own
const xrayToggle = $('#t-xray');
function setXray(on) {
  xray = on; if (xrayToggle) xrayToggle.checked = on;
  under.visible = on;
  terrainMesh.material.opacity = on ? .2 : 1; terrainMesh.material.depthWrite = !on;
  skirtMats.forEach(m => { m.opacity = on ? .25 : 1; m.depthWrite = !on; });
  forestMeshes.forEach(f => f.visible = !on);
  worldSprites.forEach(sp => { if (sp.parent === scene) sp.visible = !on && spiritToggle.checked; });   // surface figures step aside so the depths are clear
  waterMat.uniforms.alpha.value = on ? .45 : .9;
  const toggle = card.querySelector('[data-xray]');
  if (toggle) toggle.textContent=tr(on ? 'xrayOff' : 'xrayOn');
}
xrayToggle?.addEventListener('change', () => { autoXray = false; setXray(xrayToggle.checked); });

/* Painted figures stand in the world where their stories happen */
const loader = new THREE.TextureLoader();
const worldSprites = [];
for (const e of ENTITIES) {
  if (!e.sprite || !PLACES[e.id] || PLACES[e.id][0] === null) continue;
  const [x, z] = PLACES[e.id];
  const tex = loader.load(e.sprite); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: .08, depthWrite: false, fog: false, toneMapped: false }));
  let s = e.id === 'golden-pig' || e.id === 'bulgasari' ? 6.5 : 8.5;
  if (PLACES[e.id][3] === 'under') s = Math.min(s, (PLACES[e.id][4] || 3) + 1.9);
  sp.scale.set(s, s, 1); sp.userData.base = s; sp.renderOrder = FIGURE_ORDER; sp.center.set(.5, 0);
  if (PLACES[e.id][3] === 'under') { sp.position.set(x, ground(x, z) - (PLACES[e.id][4] || 3) - 2.4, z); under.add(sp); }
  else { sp.position.set(x + 3.2, ground(x + 3.2, z + 1.5) + .1, z + 1.5); scene.add(sp); }
  sp.userData.id = e.id; worldSprites.push(sp);
}
{ // the toad that repays a kindness, facing the great centipede in the sea-cliff cave
  const [x, z, , , depth] = PLACES.jine, tx = loader.load(new URL('../img/sprite-jine-toad.webp', import.meta.url).href); tx.colorSpace = THREE.SRGBColorSpace;
  const toad = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, alphaTest: .08, depthWrite: false })); toad.center.set(.5, 0); toad.scale.set(5.5, 5.5, 1); toad.renderOrder = FIGURE_ORDER;
  toad.position.set(x - 2.5, ground(x - 2.5, z + 1.5) - (depth || 3) - 2.4, z + 1.5); under.add(toad);
}

/* ------------------------------------------------------------ markers */
const orbTex = radialTexture([[0, 'rgba(255,255,255,1)'], [.18, 'rgba(255,255,255,.95)'], [.4, 'rgba(255,255,255,.3)'], [1, 'rgba(255,255,255,0)']]);
const markers = [];
for (const e of ENTITIES) {
  const pl = PLACES[e.id]; if (!pl) continue;
  let pos;
  if (pl[0] === null) pos = e.id === 'yoseong' ? COMET_POS.clone().add(new THREE.Vector3(14, -6, 0)) : MOON_POS.clone().add(new THREE.Vector3(-12, -8, 0));
  else if (pl[3] === 'water') pos = new THREE.Vector3(pl[0], Math.min(H(pl[0], pl[1]) + .9, -1), pl[1]);
  else if (pl[3] === 'under') pos = new THREE.Vector3(pl[0], ground(pl[0], pl[1]) - (pl[4] || 3), pl[1]);
  else pos = new THREE.Vector3(pl[0], ground(pl[0], pl[1]) + 6.5, pl[1]);
  const layer = pl[3];
  const anchor = layer === 'water' ? new THREE.Vector3(pos.x, 3.2, pos.z) : layer === 'under' ? new THREE.Vector3(pos.x, ground(pos.x, pos.z) + 2.4, pos.z) : pos.clone();
  const color = new THREE.Color(e.color);
  const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: orbTex, color, transparent: true, depthWrite: false, depthTest: layer === 'surface' || layer === 'sky', blending: THREE.AdditiveBlending, fog: pl[0] !== null }));
  if (layer === 'under' && e.sprite) pos.x -= Math.min(8.5, (pl[4] || 3) + 1.9) * .45 + 1.6;   // beside the figure, not in its chest
  orb.position.copy(pos); orb.scale.setScalar(pl[0] === null ? 7 : 3.6); orb.userData.id = e.id; orb.renderOrder = FX_ORDER; scene.add(orb);
  let beam = null;
  if (layer === 'surface') {
    beam = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 6.5, 6, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false }));
    beam.position.set(pos.x, pos.y - 3.25, pos.z); beam.renderOrder = FX_ORDER; scene.add(beam);
  }
  const pin = document.createElement('button');
  pin.className = 'map-pin'; pin.type = 'button'; pin.style.setProperty('--c', e.color);
  const badge = { water: '≈ ' + tr('underwater'), under: '↓ ' + tr('underground'), sky: '↑ ' + tr('sky') }[layer];
  pin.innerHTML = `<span class="pl">${badge ? `<span class="lyr">${badge}</span>` : ''}${e.name}<span class="ko">${e.ko}</span></span>`;
  pin.setAttribute('aria-label', `${e.name}: ${PLACE_NAMES[e.id] || pl[2]}`);
  pin.addEventListener('click', ev => { ev.stopPropagation(); select(e.id); });
  labelsEl.append(pin);
  const subject = worldSprites.find(sp => sp.userData.id === e.id);
  const fig = subject?.parent === scene ? subject : null;
  markers.push({ e, pos, anchor, layer, orb, beam, pin, fig, subject, place: PLACE_NAMES[e.id] || pl[2], seed: Math.random() * 10, visible: true });
}
const regionEls = REGIONS.map(([x, z, name, ko]) => {
  const el = document.createElement('div'); el.className = 'map-region'; el.innerHTML = REGION_NAMES ? `${ko}<small>${name}</small>` : `${name}<small>${ko}</small>`; labelsEl.append(el);
  return { el, pos: new THREE.Vector3(x, ground(x, z) + 10, z) };
});

/* ----------------------------------------------------------- the diorama camera
   A fixed tilt that eases lower as you zoom in. Drag turns and tilts the board, right-drag pans,
   the wheel zooms; the buttons and Q/E still turn it in quarter steps. */
const R_MIN = 10, R_MAX = 1500, QUARTER = Math.PI / 2;
const phiFor = r => lerp(1.12, .7, sstep(R_MIN, 416, r));        // angle from straight down: low and cinematic up close, map-like from afar
// Include the nearer edge of the board at the overview pitch. Portrait views
// need more distance to fit the east and west edges than wide displays do.
const overviewRadius = () => Math.min(R_MAX, Math.max(570, 82 + 709 * host.clientHeight / Math.max(1,host.clientWidth)));
const OVERVIEW = { target: new THREE.Vector3(0, 0, 16), r: overviewRadius(), theta: 0 };
let activeMarker = null, returnView = null, centered = false;
const north = () => Math.round(cur.theta / (2*Math.PI)) * 2*Math.PI;
const maxZoomOut = () => Math.min(R_MAX, OVERVIEW.r*1.08);
const minZoom = () => !V.watching && centered && activeMarker?.subject ? Math.max(R_MIN,activeMarker.subject.userData.base*3.55) : R_MIN;
function interruptMove() {
  const destination = V.flightEnd?.();
  V.stopFlight?.();
  if (destination && centered && !V.watching) {
    want.target.copy(destination.p);
    want.r=destination.r;
    want.theta=destination.th;
    want.tilt=destination.tl;
  }
}
function setZoom(r) {
  want.r = clamp(r,minZoom(),maxZoomOut());
}
const target = OVERVIEW.target.clone(), want = { target: target.clone(), r: OVERVIEW.r, theta: 0, tilt: 0 };
const cur = { r: OVERVIEW.r, theta: 0, tilt: 0 };
const phiNow = () => clamp(phiFor(cur.r) + cur.tilt, .12, 1.4);   // drag up/down tilts the board away from the zoom-linked default
function camUpdate(dt) {
  const k = reduceMotion ? 1 : 1 - Math.pow(.002, dt);
  target.lerp(want.target, k);
  cur.r += (want.r - cur.r) * k; cur.theta += (want.theta - cur.theta) * k; cur.tilt += (want.tilt - cur.tilt) * k;
  const phi = phiNow();
  camera.position.set(target.x + cur.r * Math.sin(phi) * Math.sin(cur.theta), target.y + cur.r * Math.cos(phi), target.z + cur.r * Math.sin(phi) * Math.cos(cur.theta));
  const minY = xray ? -Infinity : ground(camera.position.x, camera.position.z) + 1.5;
  if (camera.position.y < minY) camera.position.y = minY;
  camera.lookAt(target);
}
const clampTarget = () => { want.target.x = clamp(want.target.x, BOARD.x0 + 10, BOARD.x1 - 10); want.target.z = clamp(want.target.z, BOARD.z0 + 10, BOARD.z1 - 10); };
const surfaceY = (x, z) => { let h = 0; for (const [dx, dz] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) h += ground(x + dx, z + dz); return h / 5; };
function panBy(dx, dy) {
  centered = false;   // screen pixels → ground movement, so the land follows the pointer
  const h = host.clientHeight || 600, wpp = 2 * cur.r * Math.tan(FOV * Math.PI / 360) / h;
  const right = new THREE.Vector3(Math.cos(cur.theta), 0, -Math.sin(cur.theta)), fwd = new THREE.Vector3(-Math.sin(cur.theta), 0, -Math.cos(cur.theta));
  want.target.addScaledVector(right, -dx * wpp).addScaledVector(fwd, dy * wpp / Math.max(.3, Math.cos(phiNow())));
  clampTarget(); want.target.y = surfaceY(want.target.x, want.target.z);
}
const snapTheta = () => { want.theta = Math.round(want.theta / QUARTER) * QUARTER; };
const canvas = renderer.domElement;
const pointers = new Map();
let dragMode = null, moved = 0;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (pointers.size >= 2) return;
  interruptMove();
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  dragMode = e.button === 2 || e.shiftKey ? 'pan' : 'turn';
  moved = pointers.size > 1 || e.button !== 0 ? 6 : 0;
});
canvas.addEventListener('pointermove', e => {
  const last = pointers.get(e.pointerId);
  if (!last) { hover(e); return; }
  const dx = e.clientX-last[0], dy = e.clientY-last[1];
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  moved += Math.abs(dx) + Math.abs(dy);
  if (moved < 6) return;
  if (pointers.size === 2) {
    // Compare the moving finger with its own previous position. Midpoint
    // translation pans, while a change in separation only changes distance.
    const [x,y] = [...pointers].find(([id])=>id!==e.pointerId)[1];
    const d = Math.hypot(e.clientX-x,e.clientY-y);
    const prev = Math.hypot(last[0]-x,last[1]-y);
    if (d>4 && prev>4) setZoom(want.r*prev/d);
    if (!centered && !V.watching) panBy(dx/2,dy/2);
  } else if (dragMode === 'turn') {
    want.theta -= dx * .006;
    want.tilt = clamp(want.tilt - dy * .004, -.9, .55);
  } else panBy(dx,dy);
});
const endPointer = e => {
  if (!pointers.delete(e.pointerId)) return;
  if (pointers.size) { dragMode='turn'; moved=6; return; }
  if (moved < 6 && e.type === 'pointerup') click(e);
  dragMode = null;
};
for (const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,endPointer);
/* Where the pointer meets the land: march the ray against the height field (cheap, and works with x-ray on) */
function groundAt(e) {
  setNdc(e); ray.setFromCamera(ndc, camera);
  const o = ray.ray.origin, d = ray.ray.direction; let prev = 0;
  for (let t = 1; t < 1600; t += Math.max(.5, t * .01)) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    if (y <= ground(x, z)) { let a = prev, b = t; for (let k = 0; k < 12; k++) { const m = (a + b) / 2; (o.y + d.y * m <= ground(o.x + d.x * m, o.z + d.z * m)) ? b = m : a = m; } return new THREE.Vector3(o.x + d.x * b, 0, o.z + d.z * b); }
    prev = t;
  }
  return null;
}
const centreOn = (p, r) => { if (!p) return; centered = false; want.target.set(p.x, 0, p.z); clampTarget(); want.target.y = surfaceY(want.target.x, want.target.z); if (r) setZoom(r); };
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  interruptMove();
  const delta = e.deltaY * (e.deltaMode===1 ? 16 : e.deltaMode===2 ? host.clientHeight : 1);
  const r0 = want.r;
  setZoom(want.r * Math.exp(clamp(delta,-120,120)*.00165));
  if (V.watching || centered || r0===want.r) return;
  const p = groundAt(e); if (!p) return;                 // zoom toward the spot under the pointer
  const f = 1 - want.r / r0; want.target.x += (p.x - want.target.x) * f; want.target.z += (p.z - want.target.z) * f; clampTarget();
  want.target.y = surfaceY(want.target.x, want.target.z);
}, { passive: false });
canvas.addEventListener('dblclick', e => {
  if (V.watching) return;
  if (pick(e)) { V.stopFlight?.(); refocus(); setZoom(want.r*.78); }
  else centreOn(groundAt(e),want.r*.55);
});

function goOverview() {
  V.stopFlight?.();
  centered = false;
  want.target.copy(OVERVIEW.target); want.r = OVERVIEW.r; want.tilt = 0; want.theta = north();
  revealMap();
}
function refocus() {
  const m = activeMarker;
  if (!m) return;
  centered=true;
  want.theta=north()+(m.e.id==='jangsanbeom' ? .38 : 0);
  want.tilt=0;
  const below = m.layer==='water' || m.layer==='under';
  if (below !== xray) { setXray(below); autoXray=below; }
  if (m.subject && spiritToggle.checked) {
    const size=m.subject.userData.base;
    const h=host.clientHeight;
    const width=host.clientWidth<=860 ? host.clientWidth : host.clientWidth-$('.map-layers').offsetWidth-card.offsetWidth-48;
    // Sprite origins are at the feet, and the pin is above the head.
    // Reserve room for both caption and controls before fitting its size.
    const fraction=Math.min(.365, Math.max(.23,(h-(host.clientWidth<=860?146:218))/h*.57), width/h*.73);
    setZoom(size/(2*Math.tan(FOV*Math.PI/360)*Math.max(.17,fraction)));
    want.target.copy(m.subject.position);
    want.target.y+=size*.53/Math.sin(phiFor(want.r));
  } else {
    want.target.copy(m.pos);
    want.r=m.layer==='sky' ? 135 : below ? 56 : 48;
    if (m.layer==='surface') want.target.y-=3.2;
  }
}
const nav = document.createElement('div');
nav.className = 'map-panel map-nav'; nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', tr('viewControls'));
nav.innerHTML = `<button data-nav="rotl" title="${tr('turnLeft')} (Q)" aria-label="${tr('turnLeft')}">⟲</button>
<button data-nav="north" class="compass" title="${tr('faceNorth')} (N)" aria-label="${tr('faceNorth')}"><span>N</span></button>
<button data-nav="rotr" title="${tr('turnRight')} (E)" aria-label="${tr('turnRight')}">⟳</button>
<span class="sep"></span>
<button data-nav="out" title="${tr('zoomOut')} (−)" aria-label="${tr('zoomOut')}">−</button>
<output class="zoom-value" aria-live="off"></output>
<button data-nav="in" title="${tr('zoomIn')} (+)" aria-label="${tr('zoomIn')}">+</button>
<button data-nav="focus" hidden title="${tr('refocus')} (F)" aria-label="${tr('refocus')}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2"/><path d="M12 0v7M12 17v7M0 12h7M17 12h7"/></svg></button>
<span class="sep"></span>
<button data-nav="home" title="${tr('wholeValley')} (Home)" aria-label="${tr('wholeValley')}">⌂</button>`;
document.querySelector('.map-ui').append(nav);
const compassNeedle = nav.querySelector('.compass span');
const zoomValue=nav.querySelector('.zoom-value'), focusButton=nav.querySelector('[data-nav="focus"]');
const zoomIn=nav.querySelector('[data-nav="in"]'), zoomOut=nav.querySelector('[data-nav="out"]');
function navDo(k) {
  if (k==='focus' && !activeMarker) return;
  interruptMove();
  if (k === 'focus') { refocus(); V.flyToTarget?.(650); }
  if (k === 'rotl') { snapTheta(); want.theta -= QUARTER; }
  if (k === 'rotr') { snapTheta(); want.theta += QUARTER; }
  if (k === 'north') { want.theta = Math.round(want.theta / (Math.PI * 2)) * Math.PI * 2; want.tilt = 0; }
  if (k === 'in') setZoom(want.r / 1.3);
  if (k === 'out') setZoom(want.r * 1.3);
  if (k === 'home') { closeCard(false); goOverview(); }
  if (k === 'xray') { autoXray = false; setXray(!xray); }
  const step = 40 * want.r / R_MAX + 6;
  if (k === 'left') panBy(step * 4, 0); if (k === 'right') panBy(-step * 4, 0);
  if (k === 'up') panBy(0, step * 4); if (k === 'down') panBy(0, -step * 4);
  revealMap();
}
nav.addEventListener('click', e => { const b = e.target.closest('[data-nav]'); if (b) navDo(b.dataset.nav); });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, select, textarea, [contenteditable]')) return;
  const k = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', x: 'xray', X: 'xray', q: 'rotl', Q: 'rotl', e: 'rotr', E: 'rotr', '+': 'in', '=': 'in', '-': 'out', _: 'out', Home: 'home', f: 'focus', F: 'focus', n: 'north', N: 'north' }[e.key];
  if (k) { e.preventDefault(); navDo(k); }
  if (e.key === 'Escape') closeCard();
});

/* Keep the focused spot centred in the free space between the side panels and the card */
let viewShift = 0;
function shiftWanted() {
  if (V.watching) return 0;
  if (host.clientWidth<=860) return 0;
  const right = card.classList.contains('is-open') ? card : $('.map-routes');
  return (right.offsetWidth - $('.map-layers').offsetWidth)/2;
}

const HOOKS = { preCam: [], onSelect: [], onClose: [], pick: [] };   // used by optional modules (valley-play.js)
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const setNdc = e => { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
function pick(e) {
  setNdc(e); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(markers.filter(m => m.visible).map(m => m.orb))[0];
  return hit?.object.userData.id ?? HOOKS.pick.reduce((id, f) => id || f(ray), null);
}
function hover(e) { if (V.watching) { canvas.style.cursor = "grab"; return; } canvas.style.cursor = pick(e) || V.landmarkHit?.(ray) ? 'pointer' : 'grab'; }
function click(e) { if (V.watching) return; const id = pick(e); if (id) select(id); else if (!V.visitLandmark?.(ray)) centreOn(groundAt(e)); }   // empty land: bring that spot to the centre

/* ---------------------------------------------------------- selection */
/* The selected creature's painted figure stands in the left column, between the title and the layer controls */
const figure = $('#map-figure');
function layoutFigure() {
  if (!figure) return;
  const l = $('.map-layers'), top = 18, bottom = l.offsetHeight + 32;
  figure.style.top = top + 'px'; figure.style.bottom = bottom + 'px';
  const cramped = host.clientWidth<=860 || host.clientHeight - top - bottom < 170;
  figure.classList.toggle('is-cramped', cramped);
  figure.parentElement.classList.toggle('has-figure', !cramped && figure.classList.contains('is-open'));
}
const railObserver = new ResizeObserver(() => {
  host.parentElement.style.setProperty('--map-guide', $('.map-title').offsetHeight+'px');
  layoutFigure();
});
railObserver.observe($('.map-title'));
railObserver.observe($('.map-layers'));
function showFigure(e) {
  if (!figure) return;
  if (!e.sprite) { figure.classList.remove('is-open'); figure.parentElement.classList.remove('has-figure'); return; }
  layoutFigure();
  const img = figure.querySelector('img'); img.src = e.sprite; img.alt = e.name;
  figure.querySelector('figcaption').innerHTML = `${esc(e.name)} <span lang="ko">${esc(e.ko)}</span>`;
  figure.style.setProperty('--c', e.color); figure.classList.add('is-open'); figure.parentElement.classList.toggle('has-figure', !figure.classList.contains('is-cramped'));
}
addEventListener('resize', layoutFigure);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function revealMap() {
  if (host.clientWidth>860) return;
  // Search and card controls sit below the canvas. Let focus and the
  // mobile keyboard finish moving the document before returning to the map.
  requestAnimationFrame(()=>{
    if (!V.watching && window.scrollY>0) window.scrollTo({top:0,behavior:'instant'});
  });
}
let tour = null;
function select(id, { fly = true } = {}) {
  V.leaveWatch?.();
  const m = markers.find(x => x.e.id === id); if (!m) return;
  markers.forEach(x => x.pin.classList.toggle('is-active', x === m));
  V.stopFlight?.();
  if (!activeMarker) returnView={target:want.target.clone(),r:want.r,theta:want.theta,tilt:want.tilt,xray};
  activeMarker=m;
  focusButton.hidden=false;
  // Selecting a search result in a hidden class should reveal its location.
  if (!m.visible) document.querySelector('[data-layer="'+m.e.class+'"]')?.click();
  card.classList.add('is-open');
  if (fly) refocus();
  const e = m.e;
  const media = e.img ? `<div class="mc-media" style="background-image:url(${e.img})"></div>` : `<div class="mc-media"><div class="seal-art" style="--c:${e.color}">${e.seal}</div></div>`;
  const tourNav = tour ? `<p class="mc-place" style="margin-top:.8rem">${tr('journeyStop', { n: tour.j.number, i: tour.i + 1, total: tour.j.stops.length })}</p><div class="mc-actions" style="margin-top:.4rem"><button class="btn" data-tour="-1" ${tour.i === 0 ? 'disabled' : ''}>← ${tr('prev')}</button><button class="btn btn-primary" data-tour="1">${tour.i + 1 === tour.j.stops.length ? tr('finish') : tr('nextStop') + ' →'}</button></div>` : '';
  card.innerHTML = `<button class="close" aria-label="${tr('close')}">×</button>${media}<div class="mc-body"><span class="class-tag" style="--c:${e.color}">${esc(e.className)} · ${esc(e.subtype)}</span><h2>${esc(e.name)} <span class="ko" lang="ko">${esc(e.ko)}</span></h2><p class="mc-place">◆ ${esc(m.place)}</p><p class="tagline">${esc(e.tagline)}</p><p>${esc(e.summary)}</p><div class="mc-actions"><a class="btn btn-primary" href="${P}/entries/${e.id}/">${tr('readEntry')}</a>${m.layer === 'under' || m.layer === 'water' ? `<button class="btn" data-xray>${tr(xray ? 'xrayOff' : 'xrayOn')}</button>` : ''}</div>${tourNav}</div>`;
  showFigure(e);
  card.scrollTop=0;
  if (fly) revealMap();
  history.replaceState(null, '', `#${id}`);
  for (const f of HOOKS.onSelect) f(m, fly);
}
function closeCard(restore=true) {
  if (activeMarker) V.stopFlight?.();
  for (const f of HOOKS.onClose) f();
  figure?.classList.remove('is-open');
  figure?.parentElement.classList.remove('has-figure');
  if (autoXray) { autoXray=false; setXray(false); }
  card.classList.remove('is-open');
  markers.forEach(x=>x.pin.classList.remove('is-active'));
  stopTour(true);
  activeMarker=null;
  centered=false;
  focusButton.hidden=true;
  if (returnView && restore) {
    want.target.copy(returnView.target);
    want.r=returnView.r;
    want.theta=returnView.theta+Math.round((cur.theta-returnView.theta)/(Math.PI*2))*Math.PI*2;
    want.tilt=returnView.tilt;
    if (returnView.xray!==xray) setXray(returnView.xray);
    V.flyToTarget?.(790);
  }
  returnView=null;
  history.replaceState(null,'',location.pathname+location.search);
  revealMap();
}
card.addEventListener('click', ev => {
  if (ev.target.closest('.close')) closeCard();
  const xb = ev.target.closest('[data-xray]'); if (xb) { autoXray = false; setXray(!xray); xb.textContent = tr(xray ? 'xrayOff' : 'xrayOn'); }
  const t = ev.target.closest('[data-tour]'); if (t && tour) stepTour(+t.dataset.tour);
});

/* ------------------------------------------------------ journey routes */
const routeSelect = $('#route-select'), walkBtn = $('#route-walk'), routeNote = $('#route-note');
let routeObj = null, routeSpark = null, routeCurve = null;
function showRoute(jid) {
  if (routeObj) { scene.remove(routeObj, routeSpark); routeObj.geometry.dispose(); routeObj = routeSpark = routeCurve = null; }
  const j = JOURNEYS.find(x => x.id === jid); walkBtn.disabled = !j;
  markers.forEach(m => m.pin.style.opacity = '');
  if (!j) { routeNote.textContent = tr('routeNote'); return; }
  const pts = j.stops.map(id => markers.find(m => m.e.id === id)).filter(Boolean).filter(m => m.layer !== 'sky').map(m => m.layer === 'surface' ? m.pos.clone().setY(m.pos.y - 4) : m.anchor.clone().setY(Math.max(ground(m.anchor.x, m.anchor.z), .5)));
  const dense = [];
  for (let i = 0; i < pts.length - 1; i++) for (let t = 0; t < 1; t += .1) { const p = pts[i].clone().lerp(pts[i + 1], t); p.y = Math.max(ground(p.x, p.z), .5) + 2.2 + Math.sin(t * Math.PI) * 4; dense.push(p); }
  dense.push(pts.at(-1));
  routeCurve = new THREE.CatmullRomCurve3(dense);
  routeObj = new THREE.Mesh(new THREE.TubeGeometry(routeCurve, 300, .32, 6), new THREE.MeshBasicMaterial({ color: '#e6b46e', transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false }));
  routeSpark = new THREE.Sprite(new THREE.SpriteMaterial({ map: orbTex, color: '#ffe2a8', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  routeSpark.scale.setScalar(5); scene.add(routeObj, routeSpark);
  markers.forEach(m => m.pin.style.opacity = j.stops.includes(m.e.id) ? '' : '.25');
  routeNote.innerHTML = `${tr('nStops', { n: j.stops.length })}: ${j.stops.map(id => esc(byId.get(id)?.name || id)).join(' → ')}. <a href="${P}/journeys/${j.id}/">${tr('readJourney')}</a>`;
  goOverview();
}
routeSelect.addEventListener('change', () => { stopTour(false); showRoute(routeSelect.value); });
walkBtn.addEventListener('click', () => { const j = JOURNEYS.find(x => x.id === routeSelect.value); if (j) { tour = { j, i: 0 }; select(j.stops[0]); } });
$('#route-reset').addEventListener('click', () => { stopTour(true); routeSelect.value = ''; showRoute(''); closeCard(); goOverview(); });
function stepTour(d) {
  tour.i += d;
  if (tour.i >= tour.j.stops.length) { const j = tour.j; stopTour(true); card.innerHTML = `<button class="close" aria-label="${tr('close')}">×</button><div class="mc-body"><p class="eyebrow">${tr('routeComplete')}</p><h2>${esc(j.title)}</h2><p>${tr('routeDone', { n: j.number })}</p><div class="mc-actions"><a class="btn btn-primary" href="${P}/journeys/${j.id}/">${tr('takeJourney')}</a></div></div>`; return; }
  select(tour.j.stops[tour.i]);
}
function stopTour(closeIt) { tour = null; if (closeIt) card.classList.remove('is-open'); }

/* ------------------------------------------------------------ layers */
const layerState = {};
document.querySelectorAll('[data-layer]').forEach(cb => {
  layerState[cb.dataset.layer] = cb.checked;
  cb.addEventListener('change', () => { layerState[cb.dataset.layer] = cb.checked; markers.forEach(m => { m.visible = layerState[m.e.class]; m.orb.visible = m.visible; if (m.beam) m.beam.visible = m.visible; }); });
});
const spiritToggle = $('#t-spirit'), labelToggle = $('#t-labels'), tiltToggle = $('#t-tilt');
spiritToggle.addEventListener('change', () => { spirit.visible = spiritToggle.checked; worldSprites.forEach(s => s.visible = spiritToggle.checked); });
labelToggle.addEventListener('change', () => regionEls.forEach(r => r.el.style.display = labelToggle.checked ? '' : 'none'));

/* ----------------------------------------------------- miniature lens (tilt-shift) */
const rt = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
const post = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: rt.texture }, res: { value: new THREE.Vector2(1, 1) }, amount: { value: 1 }, focusX: { value: .5 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res; uniform float amount, focusX; varying vec2 vUv;
void main(){
  float d = abs(vUv.y - .5);
  float b = smoothstep(.14, .5, d) * amount * 9.;
  vec4 c = texture2D(tDiffuse, vUv);
  if (b > .25) {
    vec4 acc = c; float w = 1.;
    for (int i = 1; i < 20; i++) { float a = float(i) * 2.39996; float r = sqrt(float(i)) / 4.4; acc += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r * b / res); w += 1.; }
    c = acc / w;
  }
  vec2 q = vUv - vec2(focusX, .5); c.rgb *= 1. - dot(q * vec2(1., 1.2), q * vec2(1., 1.2)) * .85;
  gl_FragColor = c;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  depthTest: false, depthWrite: false
});
const postScene = new THREE.Scene(), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));

/* --------------------------------------------------------- frame loop */
const proj = new THREE.Vector3(), dummy = new THREE.Object3D();
let lastT = performance.now(), started = false;
let hq = null;         // optional render pipeline (valley-hq.js): replaces the plain render + tilt-shift pass
const setRenderer = p => { hq = p; resize(); };
function resize() {
  const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  const pr = renderer.getPixelRatio(); rt.setSize(Math.round(w * pr), Math.round(h * pr)); post.uniforms.res.value.set(w * pr, h * pr);
  hq?.resize(Math.round(w * pr), Math.round(h * pr));
  if (V.watching) return;
  const oldRadius=OVERVIEW.r;
  OVERVIEW.r=overviewRadius();
  if (returnView && returnView.r===oldRadius) returnView.r=OVERVIEW.r;
  const dest=V.flightEnd?.();
  if (!activeMarker && (dest?.r ?? want.r)===oldRadius) {
    if (dest) dest.r=OVERVIEW.r;
    else want.r=OVERVIEW.r;
  }
  if (centered && activeMarker && oldRadius!==OVERVIEW.r) {
    V.stopFlight?.();
    refocus();
  }
}
new ResizeObserver(resize).observe(host); resize();

V.centreOn=centreOn;
V.revealMap=revealMap;
const onFrame = [];   // per-frame hooks (used by the local scene test)
if (new URLSearchParams(location.search).has('shot')) window.KOA_V = { want, cur, target, camera, PLACES, WS, select: id => select(id), snap() { cur.r = want.r; cur.theta = want.theta; cur.tilt = want.tilt; target.copy(want.target); } };   // capture tool hook (tools/scene_test/cdp_shot.mjs)
Object.assign(V, { THREE, mists, glowTex, moonGlow, setXray, resize, scene, camera, renderer, ground, H, place, KIT, loadKit, kitMat, glowMat, PLACES, PATHS, RIVER, BOARD, rand, nearPlace, pathDist, riverDist, onFrame, MOON_POS, MOON_DIR, lamp, imugi, WS, setRenderer, waterMat, moonLight, target, card, moonGroup, dog, under, spirit, worldSprites, markers, terrainMesh, forestMeshes, FIGURE_ORDER, HOOKS, want, cur, select, closeCard, ENTITIES, canvas, host, xrayIsOn: () => xray, tr, R_MIN, R_MAX, OVERVIEW });
if (!new URLSearchParams(location.search).has('classic')) {   // HD terrain + look + life + interaction, tiered by device (valley-hd.js)
  try { const { upgrade } = await import('./valley-hd.js' + new URL(import.meta.url).search); await upgrade(V); }
  catch (err) { console.warn('valley upgrade failed: classic map', err); }
}
const version = new URL(import.meta.url).search;
try {
  const { installJournal } = await import('./journal.js' + version);
  installJournal(V, esc);
} catch (error) { console.warn('Field journal unavailable', error); }
if (window.KOA_TEST || V.tier === 'full') try {
  const { default: extras } = await import('./valley-test.js' + new URL(import.meta.url).search);
  await extras(V);
} catch (error) { console.warn('Valley details unavailable', error); }
if (V.tier) try {
  const { nightWatch } = await import('./valley-watch.js' + version);
  await nightWatch(V);
} catch (error) { console.warn('Night watch unavailable', error); }
/* Protect the readable area of the map. Keep full text metrics independent of
   the current zoom, so switching to a dot never feeds back into measurement. */
function makeLabelLayout() {
  const shell = host.parentElement;
  const reserved = '.map-title,.map-layers,.map-routes,.map-figure.is-open,.map-card.is-open,.map-search,.map-mini,.map-nav,.watch-bar';
  const project = new THREE.Vector3();
  const overlaps = (a,b,pad=4) => a.l < b.r+pad && a.r > b.l-pad && a.t < b.b+pad && a.b > b.t-pad;
  const box = (x,y,width,height) => ({l:x-width/2, r:x+width/2, t:y-height, b:y});
  function measure() {
    const row = document.createElement('div');
    row.style.cssText = 'position:absolute;inset:0;visibility:hidden;pointer-events:none';
    for (const m of markers) {
      const clone = m.pin.cloneNode(true);
      clone.className = 'map-pin';
      row.append(clone);
    }
    labelsEl.append(row);
    markers.forEach((m,i) => {
      m.width = row.children[i].offsetWidth + 2;
      m.height = row.children[i].offsetHeight + 1;
    });
    row.remove();
  }
  measure();
  document.fonts.ready.then(measure);
  addEventListener('resize', measure);

  return (w,h) => {
    if (V.watching) return;
    // Batch DOM reads before updating any transforms.
    const origin = host.getBoundingClientRect(), blocks = [];
    for (const el of shell.querySelectorAll(reserved)) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height || rect.top>=origin.bottom || getComputedStyle(el).visibility==='hidden') continue;
      if (el === figure && el.classList.contains('is-cramped')) continue;
      if (el.matches('.map-title') && el.parentElement.classList.contains('has-figure')) continue;
      blocks.push({l:rect.left-origin.left, r:rect.right-origin.left, t:rect.top-origin.top, b:rect.bottom-origin.top});
    }
    const regions = regionEls.map(r=>({ ...r, width:r.el.offsetWidth, height:r.el.offsetHeight }));
    const fits = b => b.l>=4 && b.r<=w-4 && b.t>=4 && b.b<=h-4 && !blocks.some(a=>overlaps(a,b,7));
    const active = markers.find(m=>m.pin.classList.contains('is-active'));
    const list = [];
    for (const m of markers) {
      if (m.pin.classList.contains('is-off')) continue;
      m.focused = m===active || m.pin.classList.contains('is-hover') || m.pin.matches(':hover, :focus-visible');
      m.priority = (m===active ? 3000 : m.focused ? 2000 : 0) - m.dist;
      list.push(m);
    }
    list.sort((a,b)=>b.priority-a.priority);

    // Give the selected illustration first claim on the scene. Nearby painted
    // figures step back if their silhouettes cover another face or a caption.
    const figures = [];
    for (const m of list) {
      const sp=m.fig;
      if (!sp?.visible) continue;
      project.copy(sp.position).applyMatrix4(camera.matrixWorldInverse);
      const depth = Math.max(.5,-project.z);
      project.applyMatrix4(camera.projectionMatrix);
      const x=(project.x*.5+.5)*w, y=(.5-project.y*.5)*h;
      const size=sp.scale.y*h*camera.projectionMatrix.elements[5]/(2*depth);
      const rect=box(x,y-size*.11,size*.5,size*.71);
      const obscured=figures.some(a=>overlaps(a,rect,0));
      const underPanel=blocks.some(a=>overlaps(a,rect,0));
      // applyPlay resets opacity every frame. Leave the classic material alone.
      if (sp.userData.dim!=null && !m.focused && (active || obscured || underPanel)) {
        sp.material.opacity *= obscured ? .09 : active ? .32 : .25;
      } else figures.push(rect);
    }
    function placePin(m) {
      const {x,y,pin}=m;
      const clear = b=>fits(b) && !figures.some(a=>overlaps(a,b,1));
      const far=m.dist>280 && !m.focused;
      let rect=box(x,y,m.width,m.height);
      let compact=far || !clear(rect);
      if (compact && m.focused) {
        // Slide an important caption away from the header or frame edge.
        const xx=Math.min(w-m.width/2-6,Math.max(m.width/2+6,x));
        for (const dy of [0,22,44,-26,-52,66]) {
          const moved=box(xx,y+dy,m.width,m.height);
          if (clear(moved)) { rect=moved; compact=false; break; }
        }
      }
      if (compact) rect=box(x,y,11,17);
      const blocked=compact && !clear(rect);
      pin.classList.toggle('is-blocked',blocked);
      pin.classList.toggle('is-far',far);
      pin.classList.toggle('is-compact',compact && !far);
      if (blocked) return;
      blocks.push(rect);
      pin.style.transform=`translate(${(rect.l+rect.r)/2}px,${rect.b}px) translate(-50%,-100%)`;
      pin.style.zIndex=String(2000-Math.round(m.dist));
    }
    for (const m of list) if (m.focused || m.dist<=280) placePin(m);
    // Try a few offsets near the region's actual position, never a clipped name.
    for (const {el,pos,width,height} of regions) {
      project.copy(pos).project(camera);
      const x=(project.x*.5+.5)*w, y=(.5-project.y*.5)*h;
      let found=false;
      if (project.z<=1 && cur.r>=120 && width) {
        for (const [dx,dy] of [[0,0],[0,-28],[0,28],[0,-58],[0,58],[-52,0],[52,0],[-60,-42],[60,-42],[-60,42],[60,42]]) {
          const rect=box(x+dx,y+dy+height/2,width,height);
          if (!fits(rect) || figures.some(a=>overlaps(a,rect))) continue;
          el.style.transform=`translate(${x+dx}px,${y+dy}px) translate(-50%,-50%)`;
          blocks.push(rect);
          found=true;
          break;
        }
      }
      el.classList.toggle('is-blocked',!found);
    }
    for (const m of list) if (!m.focused && m.dist>280) placePin(m);
  };
}
const layoutLabels = makeLabelLayout();


// captures (?shot) start the minute-long fire-dog cycle just after an eclipse, so every screenshot sees the same clear moon
const T_OFF = new URLSearchParams(location.search).has('shot') ? 60 - (performance.now() / 1000 % 60) + 33 : 0;
function frame(now) {
  const dt = Math.min(.12, (now - lastT) / 1000); lastT = now; const t = now / 1000 + T_OFF;   // generous dt cap: slow machines still arrive where they are sent
  for (const f of HOOKS.preCam) f(t, dt);
  camUpdate(dt);
  const w = host.clientWidth, h = host.clientHeight;
  viewShift += (shiftWanted() - viewShift) * Math.min(1, dt * 6);
  if (Math.abs(viewShift) > .5) camera.setViewOffset(w, h, viewShift, 0, w, h); else camera.clearViewOffset();
  post.uniforms.focusX.value = .5 - viewShift / w;
  compassNeedle.style.transform = `rotate(${cur.theta}rad)`;
  const ratio=(OVERVIEW.r/cur.r).toFixed(1)+'×';
  if (zoomValue.textContent!==ratio) zoomValue.textContent=ratio;
  zoomIn.disabled = want.r<=minZoom()+.01;
  zoomOut.disabled = want.r>=maxZoomOut()-.01;
  focusButton.classList.toggle('is-centered',centered);
  figure?.classList.toggle('is-repeated',!!(centered && activeMarker?.subject?.visible && activeMarker.subject.parent.visible && cur.r<100));
  const grow = clamp(cur.r / 110, 1, 1.8);   // painted figures stay legible from the whole-valley view
  for (const sp of worldSprites) {
    const s = sp.userData.base * (sp.parent === scene ? grow : 1);
    sp.scale.set(s,s,1);
    // A transparent figure normally leaves the depth of the trees behind it.
    // Supply real subject depth to the HQ lens, only inside its alpha mask.
    const focused = activeMarker?.subject===sp && centered && !V.watching && cur.r<110;
    if (focused && activeMarker.layer==='water') sp.visible=spirit.visible && activeMarker.visible;
    sp.material.depthWrite=focused;
    sp.material.depthFunc=focused ? THREE.AlwaysDepth : THREE.LessEqualDepth;
    sp.renderOrder=FIGURE_ORDER+(focused ? 1 : 0);
  }
  for (const m of fx) m.uniforms.time.value = t;
  waterMat.uniforms.time.value = t;

  // the sky pieces always face the viewer, like painted cut-outs hung over the model
  moonGroup.quaternion.copy(camera.quaternion);
  const cyc = (t % 60) / 60, off = (cyc - .18) * 190;      // every minute the fire dog crosses the moon
  dog.position.x = off; dog.visible = Math.abs(off) < 26;
  if (fireDog.material.map) { fireDog.position.x = off + 7.5; fireDog.position.y = Math.sin(t * 3) * .6 + 1.2; fireDog.rotation.z = Math.sin(t * 3) * .06; fireDog.visible = Math.abs(off) < 34; }
  const cover = clamp(1 - Math.abs(off) / 16, 0, 1);
  moonLight.intensity = 2.6 * (1 - cover * .7); moonGlow.material.opacity = .55 * (1 - cover * .75); waterMat.uniforms.eclipse.value = cover;

  forgeLight.intensity = 60 + Math.sin(t * 13) * 10 + Math.sin(t * 7.3) * 12;
  gateLight.intensity = 50 + Math.sin(t * 1.7) * 20;
  mists.forEach((m, i) => { m.position.x = m.userData.x + Math.sin(t * .05 + i) * 6; });

  if (swimSerpent) swimSerpent(t, spirit.visible);
  else for (let i = 0; i < SEGS; i++) {
    const a = t * .25 - i * .13, rr = 7 + Math.sin(a * 2.3) * 1.2;
    const y = -1.1 + Math.max(0, Math.sin(t * .35)) * .9 * Math.sin(i * .5 + t) + Math.sin(i * .6 - t * 2) * .2;
    dummy.position.set(46 * WS + Math.cos(a) * rr, y, -22 * WS + Math.sin(a) * rr);
    const s = .9 * (1 - i / SEGS * .75) * (i === 0 ? 1.25 : 1); dummy.scale.set(s, s * .8, s); dummy.updateMatrix(); imugi.setMatrixAt(i, dummy.matrix);
  }
  imugi.instanceMatrix.needsUpdate = true; imugi.visible = spirit.visible;
  whirl.rotation.z = -t * 1.4;
  for (const r of ripples) { const ph = ((t * .45 + r.userData.k * .5) % 1); r.scale.setScalar(1 + ph * 3.5); r.material.opacity = (1 - ph) * .6; }
  if (routeSpark && routeCurve) {
    routeObj.visible = routeSpark.visible = !V.watching;
    routeSpark.position.copy(routeCurve.getPointAt((t * .06) % 1));
  }

  camera.updateMatrixWorld();
  for (const m of markers) {
    const bob = Math.sin(t * 1.6 + m.seed) * .35;
    if (m.layer === 'under') { m.orb.position.copy(xray ? m.pos : m.anchor); m.orb.scale.setScalar(xray ? 4.4 : 2.2); }
    else if (m.layer === 'water') m.orb.position.set(m.pos.x, m.pos.y + bob * .5, m.pos.z);
    else if (m.layer === 'surface') m.orb.position.y = Math.max(m.pos.y, m.fig?.visible ? m.fig.position.y + m.fig.scale.y + 1.4 : 0) + bob;   // float above the figure's head as it grows
    if (m.beam) { const g0 = m.pos.y - 6.5, hh = m.orb.position.y - g0; m.beam.scale.y = hh / 6.5; m.beam.position.y = g0 + hh / 2; }
    m.orb.material.opacity = .75 + Math.sin(t * 2.4 + m.seed) * .25;
    if (m.layer === 'water' || (m.layer === 'under' && !xray)) proj.copy(m.anchor); else proj.copy(m.orb.position);
    proj.y += m.layer === 'sky' ? 5 : 1.4; proj.project(camera);
    const off2 = proj.z > 1 || !m.visible || Math.abs(proj.x) > 1.1 || Math.abs(proj.y) > 1.1;
    m.pin.classList.toggle('is-off', off2);
    if (!off2) {
      m.x = (proj.x*.5+.5)*w;
      m.y = (.5-proj.y*.5)*h;
      m.dist = camera.position.distanceTo(m.orb.position);
    }
  }
  post.uniforms.amount.value += ((!V.watching && !centered && (tiltToggle?.checked ?? true) ? 1 : 0) - post.uniforms.amount.value) * Math.min(1, dt * 5);
  for (const f of onFrame) f(t, dt);   // last, so hooks can adjust anything the loop set this frame
  layoutLabels(w,h);
  if (hq) hq.render(t, dt, { tilt: post.uniforms.amount.value, focusX: post.uniforms.focusX.value, focus: !V.watching && card.classList.contains('is-open') ? target : null });
  else { renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(postScene, postCam); }
  if (!started) { started = true; performance.mark("valley:first-frame"); console.info("valley ready in", Math.round(performance.measure("valley", "valley:start", "valley:first-frame").duration), "ms"); loading.classList.add('is-done'); const id = location.hash.slice(1); if (byId.has(id)) select(id); }
  requestAnimationFrame(frame);
}
try { await renderer.compileAsync(scene, camera); await renderer.compileAsync(postScene, postCam); await hq?.compile?.(); } catch (e) { /* older drivers: compile on first frame */ }
requestAnimationFrame(frame);
addEventListener('hashchange', () => { const id = location.hash.slice(1); if (byId.has(id)) select(id); else if (!id) closeCard(); });
