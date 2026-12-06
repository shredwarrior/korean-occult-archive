/* The Valley of the Unseen — WebGL folklore map (three.js).
   A moonlit valley: mountain range to the north, a village on the plain, a river
   running past the magistrate's pavilion to the western sea, a mist gate on the
   road to Jeoseung. Each archive entry is a light in the place its tales belong. */
import * as THREE from '/vendor/three.module.min.js';
import { ENTITIES, JOURNEYS, UI, P, PLACE_NAMES, REGION_NAMES } from './valley-data.js';
const t = (k, v = {}) => (UI[k] || k).replace(/\{(\w+)\}/g, (_, x) => v[x]);

const $ = s => document.querySelector(s);
const host = $('#map-canvas'), labelsEl = $('#map-labels'), card = $('#map-card'), loading = $('#map-loading');
const byId = new Map(ENTITIES.map(e => [e.id, e]));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------ placements */
/* [x, z, place, layer, depth] — layer: surface | water | under | sky (see content/map-plan.md) */
const PLACES = {
  bulgae: [null, null, 'In the sky — chasing the sun and moon', 'sky'],
  yoseong: [null, null, 'The eastern sky — a broom star', 'sky'],
  sansin: [0, -66, 'Sansingak shrine on the summit', 'surface'],
  jangsanbeom: [-40, -50, 'Granite ridge,  west peak', 'surface'],
  changgwi: [-24, -28, 'Pine path below the ridge', 'surface'],
  yeommae: [-50, -28, 'A shuttered hut deep in the northern woods', 'surface'],
  'layered-spirit': [-62, -12, 'An abandoned hamlet in the foothills (fiction)', 'surface'],
  gildal: [62, -6, 'The eastern ridge where the fox was run down', 'surface'],
  yacha: [10, -40, 'Temple gate on the mountain road', 'surface'],
  yeogwi: [20, -18, 'Yeodan altar for the unfed dead,  north of town', 'surface'],
  dongti: [-4, -12, 'A foundation cut into the hillside', 'surface'],
  'golden-pig': [36, -50, 'A cave deep under the east peak', 'under', 9],
  agwi: [10, -46, 'The hungry-ghost realm beneath the temple', 'under', 12],
  mugo: [8, 9, 'Buried beneath the magistrate’s hall', 'under', 2.5],
  jine: [56, 50, 'A cave in the sea cliff above the shore', 'under', 4],
  imugi: [46, -22, 'The bed of the mountain lake', 'water'],
  'mul-gwisin': [-16, 41, 'A deep whirlpool in the river', 'water'],
  'human-pillar': [-19, 30, 'Sealed in the bridge pier,  under the river', 'water'],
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
  gaekgwi: [-54, 30, 'The west road,  far from home', 'surface'],
  pungsu: [34, 36, 'Grave hill — a myeongdang', 'surface'],
  gumiho: [44, 40, 'Among the graves on the hill', 'surface'],
  ssitgimgut: [38, 58, 'A shore hamlet on the western sea', 'surface'],
  'jeoseung-saja': [-78, 30, 'The gate on the road to Jeoseung', 'surface'],
  bari: [-90, 46, 'The western road beyond the gate', 'surface']
};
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

/* ------------------------------------------------------------- terrain */
const RIVER = [[46, -22], [28, -8], [-14, -2], [-20, 18], [-18, 34], [-12, 48], [-4, 72]];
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
function riverDist(x, z) { let d = 1e9; for (let i = 0; i < RIVER.length - 1; i++) d = Math.min(d, segDist(x, z, RIVER[i], RIVER[i + 1])); return d; }
function H(x, z) {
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
  const dr = riverDist(x, z);
  h = lerp(h, -1.8, 1 - sstep(2.2, 8.5, dr));
  h = lerp(h, -3.5, 1 - sstep(7, 15, Math.hypot(x - 46, z + 22)));
  const shore = 60 + 5 * Math.sin(x * .06) + 3 * Math.sin(x * .13 + 1);
  h = lerp(h, -6, sstep(shore - 6, shore + 12, z));
  return h;
}
const ground = (x, z) => Math.max(H(x, z), 0);

/* ------------------------------------------------------------- renderer */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  loading.innerHTML = `<div class="container"><p>${t('noWebgl')}</p><p><a class="btn" href="${P}/archive/">${t('browseArchive')}</a></p></div>`;
  throw err;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.6;
host.append(renderer.domElement);

const scene = new THREE.Scene();
const FOG = new THREE.Color('#0c1724');
scene.fog = new THREE.FogExp2(FOG, .0042);
const camera = new THREE.PerspectiveCamera(42, 1, .5, 2000);
const MOON_DIR = new THREE.Vector3(-.28, .42, -1).normalize();

/* Sky dome with stars */
{
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { moon: { value: MOON_DIR } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform vec3 moon; varying vec3 vD; void main(){
      float h = clamp(vD.y, -0.1, 1.);
      vec3 zen = vec3(.012,.018,.04), hor = vec3(.06,.11,.16);
      vec3 c = mix(hor, zen, pow(max(h,0.), .55));
      float m = max(dot(normalize(vD), moon), 0.);
      c += vec3(.35,.42,.5) * pow(m, 30.) * .5 + vec3(.2,.25,.3) * pow(m, 4.) * .12;
      gl_FragColor = vec4(c, 1.); }`
  }));
  scene.add(sky);
  const n = 2200, p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const th = Math.random() * Math.PI * 2, y = .08 + Math.random() * .92, r = Math.sqrt(1 - y * y);
    p.set([Math.cos(th) * r * 800, y * 800, Math.sin(th) * r * 800], i * 3); s[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  scene.add(new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: { time: { value: 0 } },
    vertexShader: `attribute float seed; uniform float time; varying float a; void main(){ a = .35 + .65 * (.5 + .5 * sin(time * (1. + seed * 2.) + seed * 50.)); gl_PointSize = 1. + seed * 2.2; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.85,.9,1.), a * smoothstep(.5,.1,d)); }`
  })));
}

/* Moon, glow and the fire dog that eats it */
const moonGroup = new THREE.Group();
moonGroup.position.copy(MOON_DIR).multiplyScalar(700);
scene.add(moonGroup);
function radialTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const glowTex = radialTexture([[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.55)'], [.6, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]);
const moon = new THREE.Mesh(new THREE.CircleGeometry(22, 48), new THREE.MeshBasicMaterial({ color: '#f3ead2', fog: false }));
moon.lookAt(0, 0, 0); moonGroup.add(moon);
const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#9fb6d6', transparent: true, opacity: .55, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
moonGlow.scale.setScalar(190); moonGroup.add(moonGlow);
const dog = new THREE.Mesh(new THREE.CircleGeometry(23, 48), new THREE.MeshBasicMaterial({ color: '#05070a', fog: false }));
dog.lookAt(0, 0, 0); moonGroup.add(dog);
const dogRight = new THREE.Vector3().crossVectors(MOON_DIR, new THREE.Vector3(0, 1, 0)).normalize();

/* The broom star (yoseong): a comet low in the eastern sky */
const COMET_POS = new THREE.Vector3(560, 300, -260);
{
  const c = document.createElement('canvas'); c.width = 512; c.height = 64;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0, 'rgba(160,220,255,0)'); g.addColorStop(.75, 'rgba(180,230,255,.35)'); g.addColorStop(.97, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.moveTo(0, 32); x.quadraticCurveTo(400, 6, 506, 30); x.quadraticCurveTo(400, 58, 0, 32); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const comet = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, rotation: -.45 }));
  comet.position.copy(COMET_POS); comet.scale.set(240, 30, 1); scene.add(comet);
}

/* Lights */
scene.add(new THREE.HemisphereLight('#7f9cc0', '#1c2418', 1.25));
const moonLight = new THREE.DirectionalLight('#c6d6ff', 2.4);
moonLight.position.copy(MOON_DIR).multiplyScalar(200);
scene.add(moonLight);
function lamp(x, z, color, intensity, dist, y = 4) { const l = new THREE.PointLight(color, intensity, dist, 1.4); l.position.set(x, ground(x, z) + y, z); scene.add(l); return l; }

let terrainMesh; const forestMeshes = [];
/* Terrain mesh with vertex colours */
{
  const SIZE = 360, SEG = 210;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const C = k => new THREE.Color(k);
  const sand = C('#6f6649'), grass = C('#3f5b36'), field = C('#6d6a3e'), forest = C('#28402c'), rock = C('#5f665f'), snow = C('#aeb6ad'), bed = C('#243338'), reed = C('#57603a');
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = H(x, z);
    pos.setY(i, h);
    const slope = Math.hypot(H(x + 1, z) - H(x - 1, z), H(x, z + 1) - H(x, z - 1)) / 2;
    const n = fbm(x * .08, z * .08);
    if (h < -.2) tmp.copy(bed);
    else if (h < 1) tmp.copy(sand);
    else if (h > 36) tmp.copy(snow);
    else if (slope > .9 || h > 27) tmp.copy(rock).lerp(forest, n * .3);
    else if (h > 6) tmp.copy(forest).lerp(grass, n * .5);
    else tmp.copy(grass).lerp(field, (1 - sstep(10, 24, Math.hypot(x - 8, z - 12))) * .7 + n * .15);
    if (Math.hypot(x + 42, z - 4) < 14 && h > .3) tmp.lerp(reed, .7);
    tmp.multiplyScalar(.85 + n * .3);
    col.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  terrainMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, metalness: 0, flatShading: true, transparent: true, opacity: 1 }));
  scene.add(terrainMesh);
}

/* Water */
const waterMat = new THREE.ShaderMaterial({
  transparent: true, fog: true,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, moonDir: { value: MOON_DIR }, eclipse: { value: 0 }, alpha: { value: .93 } }]),
  vertexShader: `#include <common>
#include <fog_pars_vertex>
varying vec3 vW;
void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
  fragmentShader: `#include <common>
#include <fog_pars_fragment>
uniform float time; uniform vec3 moonDir; uniform float eclipse; uniform float alpha; varying vec3 vW;
void main(){
  vec2 p = vW.xz; float t = time;
  vec3 n = normalize(vec3(sin(p.x*.32+t*1.1)*.07 + sin(p.y*.21-t*.7)*.05 + sin((p.x+p.y)*.9+t*1.9)*.025, 1., cos(p.y*.29+t*.9)*.07 + cos(p.x*.17-t*.6)*.05 + cos((p.x-p.y)*.8-t*1.6)*.025));
  vec3 v = normalize(cameraPosition - vW); vec3 r = reflect(-v, n);
  float spec = pow(max(dot(r, moonDir), 0.), 220.) * 3.0 * (1. - eclipse);
  float glit = pow(max(dot(r, moonDir), 0.), 22.) * .25 * (1. - eclipse);
  float fres = pow(1. - max(dot(n, v), 0.), 3.);
  vec3 c = mix(vec3(.015,.05,.065), vec3(.09,.17,.23), fres) + vec3(1.,.93,.78) * (spec + glit);
  gl_FragColor = vec4(c, alpha);
#include <fog_fragment>
}`
});
{
  const w = new THREE.Mesh(new THREE.PlaneGeometry(600, 600, 1, 1), waterMat);
  w.rotation.x = -Math.PI / 2; w.position.y = 0; scene.add(w);
}

/* Trees and rocks (instanced) */
const rand = (() => { let s = 20261202; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const nearPlace = (x, z, r) => Object.values(PLACES).some(([px, pz]) => px !== null && Math.hypot(x - px, z - pz) < r);
{
  const N = 3600;
  const pine = new THREE.ConeGeometry(1, 3.4, 6); pine.translate(0, 1.7, 0);
  const tiers = new THREE.ConeGeometry(.75, 2.6, 6); tiers.translate(0, 3.2, 0);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .9, flatShading: true });
  const a = new THREE.InstancedMesh(pine, mat, N), b = new THREE.InstancedMesh(tiers, mat, N);
  const d = new THREE.Object3D(), c = new THREE.Color();
  let k = 0;
  for (let tries = 0; tries < N * 6 && k < N; tries++) {
    const x = (rand() - .5) * 330, z = (rand() - .5) * 300 - 20, h = H(x, z);
    if (h < 1.2 || h > 33) continue;
    if (Math.hypot(x - 8, z - 12) < 26 || riverDist(x, z) < 6 || nearPlace(x, z, 4.5) || Math.hypot(x + 42, z - 4) < 15) continue;
    const dense = fbm(x * .04 + 20, z * .04);
    if (dense < .42 && h < 8) continue;
    if (z > 36 && h < 6 && dense < .6) continue;
    const s = .9 + rand() * 1.4;
    d.position.set(x, h - .2, z); d.rotation.y = rand() * 6; d.scale.set(s, s * (.9 + rand() * .5), s); d.updateMatrix();
    a.setMatrixAt(k, d.matrix); b.setMatrixAt(k, d.matrix);
    c.setHSL(.36 + rand() * .06, .32 + rand() * .15, .14 + rand() * .08);
    a.setColorAt(k, c); b.setColorAt(k, c.offsetHSL(0, 0, .03));
    k++;
  }
  a.count = b.count = k; scene.add(a, b); forestMeshes.push(a, b);
  const R = 420, rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#6a6f68', roughness: 1, flatShading: true }), R);
  let r = 0;
  for (let t = 0; t < R * 8 && r < R; t++) {
    const x = (rand() - .5) * 320, z = (rand() - .5) * 260 - 30, h = H(x, z);
    if (h < 10) continue;
    const s = .6 + rand() * 2.2;
    d.position.set(x, h, z); d.rotation.set(rand() * 3, rand() * 3, rand() * 3); d.scale.set(s, s * .7, s); d.updateMatrix();
    rocks.setMatrixAt(r++, d.matrix);
  }
  rocks.count = r; scene.add(rocks); forestMeshes.push(rocks);
}

/* ------------------------------------------------------- architecture */
const M = {
  wall: new THREE.MeshStandardMaterial({ color: '#cbbd9b', roughness: .9 }),
  wood: new THREE.MeshStandardMaterial({ color: '#5a3b26', roughness: .85 }),
  tile: new THREE.MeshStandardMaterial({ color: '#2d3436', roughness: .7, flatShading: true }),
  thatch: new THREE.MeshStandardMaterial({ color: '#8a7444', roughness: 1, flatShading: true }),
  red: new THREE.MeshStandardMaterial({ color: '#8e2a20', roughness: .7 }),
  stone: new THREE.MeshStandardMaterial({ color: '#7b7d74', roughness: 1, flatShading: true }),
  window: new THREE.MeshBasicMaterial({ color: '#ffc477' }),
  white: new THREE.MeshStandardMaterial({ color: '#e8e4d8', roughness: 1, side: THREE.DoubleSide })
};
function mesh(geo, mat, x, y, z, parent = scene) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
function house(x, z, rot = 0, s = 1, { tiled = false, lit = rand() > .35 } = {}) {
  const g = new THREE.Group(); g.position.set(x, ground(x, z), z); g.rotation.y = rot; g.scale.setScalar(s); scene.add(g);
  mesh(new THREE.BoxGeometry(5, 2.2, 3), M.wall, 0, 1.1, 0, g);
  mesh(new THREE.BoxGeometry(5.6, .35, 3.6), M.stone, 0, .17, 0, g);
  if (tiled) { const roof = mesh(new THREE.CylinderGeometry(.2, 2.6, 1.8, 4, 1), M.tile, 0, 3.1, 0, g); roof.rotation.y = Math.PI / 4; roof.scale.set(1.75, 1, 1.05); }
  else { const roof = mesh(new THREE.SphereGeometry(2.4, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), M.thatch, 0, 2.15, 0, g); roof.scale.set(1.45, .7, 1.02); }
  if (lit) mesh(new THREE.PlaneGeometry(.9, .7), M.window, 1, 1.3, 1.51, g);
  return g;
}
function pavilion(x, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, ground(x, z) + .4, z); g.scale.setScalar(s); scene.add(g);
  mesh(new THREE.BoxGeometry(9, .8, 6), M.stone, 0, .4, 0, g);
  for (const px of [-3.8, -1.3, 1.3, 3.8]) for (const pz of [-2.4, 2.4]) mesh(new THREE.CylinderGeometry(.18, .18, 3.4), M.red, px, 2.5, pz, g);
  mesh(new THREE.BoxGeometry(9, .5, 6), M.wood, 0, 3.8, 0, g);
  const roof = mesh(new THREE.CylinderGeometry(.4, 4.2, 2.6, 4), M.tile, 0, 5.3, 0, g); roof.rotation.y = Math.PI / 4; roof.scale.set(1.75, 1, 1.25);
}
function gate(x, z, rot = 0, s = 1, mat = M.red) {
  const g = new THREE.Group(); g.position.set(x, ground(x, z), z); g.rotation.y = rot; g.scale.setScalar(s); scene.add(g);
  for (const px of [-2.6, 2.6]) mesh(new THREE.CylinderGeometry(.22, .25, 6.5), mat, px, 3.25, 0, g);
  mesh(new THREE.BoxGeometry(6.4, .3, .3), mat, 0, 5.6, 0, g); mesh(new THREE.BoxGeometry(6.4, .3, .3), mat, 0, 6.3, 0, g);
  for (let i = -5; i <= 5; i++) mesh(new THREE.CylinderGeometry(.05, .05, 1.2), mat, i * .48, 6.9, 0, g);
  return g;
}
function jangseung(x, z) { const y = ground(x, z); const p = mesh(new THREE.CylinderGeometry(.35, .45, 4.2, 7), M.wood, x, y + 2.1, z); mesh(new THREE.SphereGeometry(.55, 7, 6), M.red, x, y + 4.3, z); return p; }
function mound(x, z, r = 1.6) { const m = mesh(new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4f6640', roughness: 1, flatShading: true }), x, ground(x, z) - .1, z); m.scale.y = .55; }

/* Village */
[[8, 15, .2, 1.25, { tiled: true, lit: true }], [-2, 12, -.3, 1, { lit: true }], [-6, 18, .5, .8, { lit: true }], [18, 9, 0, .9], [17, 22, .6, .95, { lit: true }],
 [26, 10, -.4, .85, { lit: true }], [-8, 25, .3, .85, { lit: false }], [14, 32, .2, .9, { lit: true }], [3, 21, -.2, .9], [21, 28, .4, .9], [30, 25, -.3, .85], [2, 35, .9, .85], [-11, 32, .3, .8], [12, 20, .1, .85]]
  .forEach(([x, z, r, s, o]) => house(x, z, r, s, o || {}));
{ // schoolhouse: long low building
  const g = new THREE.Group(); g.position.set(26, ground(26, 2), 2); g.rotation.y = -.2; scene.add(g);
  mesh(new THREE.BoxGeometry(11, 2.6, 3.6), M.wall, 0, 1.3, 0, g);
  const r = mesh(new THREE.CylinderGeometry(.2, 3, 1.6, 4), M.tile, 0, 3.4, 0, g); r.rotation.y = Math.PI / 4; r.scale.set(2.8, 1, .9);
  for (let i = -4; i <= 4; i += 2) mesh(new THREE.PlaneGeometry(.9, .9), new THREE.MeshBasicMaterial({ color: '#202a2a' }), i, 1.5, 1.81, g);
}
{ // forge with chimney
  house(26, 17, -.6, .9, { tiled: false, lit: true });
  mesh(new THREE.CylinderGeometry(.5, .7, 4.5, 6), M.stone, 27.6, ground(27.6, 15.8) + 2.2, 15.8);
}
pavilion(-7.5, 2.5, 1);
// magistrate's town: red gate guarded by haetae, the hall above Mugo's buried curse
gate(2, 4.5, 0, .9, M.red);
for (const sx of [-1, 1]) { const y = ground(2 + sx * 3.2, 6); mesh(new THREE.BoxGeometry(1, 1.4, 1.6), M.stone, 2 + sx * 3.2, y + .7, 6); mesh(new THREE.SphereGeometry(.65, 8, 6), M.stone, 2 + sx * 3.2, y + 1.7, 5.6); }
house(8, 9, 0, 1.5, { tiled: true, lit: true });
jangseung(-5.5, 29); jangseung(-0.5, 29);
{ // geumjul: straw rope across the gate
  const y = ground(-3, 29) + 3.2;
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-5.5, y, 29), new THREE.Vector3(-3, y - .8, 29), new THREE.Vector3(-.5, y, 29)]);
  mesh(new THREE.TubeGeometry(curve, 20, .09, 5), M.thatch, 0, 0, 0);
}
{ // seonangdang tree with cloth strips
  const x = -38, z = 22, y = ground(x, z);
  mesh(new THREE.CylinderGeometry(.7, 1.1, 6, 7), M.wood, x, y + 3, z);
  const crown = mesh(new THREE.SphereGeometry(5, 9, 7), new THREE.MeshStandardMaterial({ color: '#2a3d2a', roughness: 1, flatShading: true }), x, y + 8, z); crown.scale.y = .75;
  const cloth = ['#c8402e', '#e8e4d8', '#3c6fb0', '#e0b54e', '#e8e4d8'];
  cloth.forEach((c, i) => mesh(new THREE.PlaneGeometry(.35, 1.6), new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide }), x + Math.cos(i * 1.3) * 1.1, y + 4.2, z + Math.sin(i * 1.3) * 1.1));
  for (let i = 0; i < 14; i++) mesh(new THREE.DodecahedronGeometry(.5 + rand() * .4, 0), M.stone, x + 2 + rand() * 1.5, y + rand() * 1.2, z + 1 + rand() * 1.5);
}
{ // stone bridge across the river
  const z = 30, y = 1.3;
  mesh(new THREE.BoxGeometry(14, .6, 3), M.stone, -19, y, z);
  for (const px of [-24, -19, -14]) mesh(new THREE.CylinderGeometry(.8, 1, 3, 7), M.stone, px, y - 1.6, z);
}
{ // mountain shrine & temple gate
  const x = 0, z = -66, y = ground(x, z);
  const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
  mesh(new THREE.BoxGeometry(3.2, 2, 2.6), M.red, 0, 1, 0, g);
  const r = mesh(new THREE.CylinderGeometry(.2, 2.6, 1.6, 4), M.tile, 0, 2.7, 0, g); r.rotation.y = Math.PI / 4; r.scale.set(1.2, 1, 1);
  lamp(x, z + 2, '#ff5a3c', 40, 26, 3);
  gate(10, -40, .3, .85, M.red);
}
{ // abandoned hamlet (fiction) — dark, roofless
  for (const [x, z, r] of [[-62, -12, .4], [-58, -6, -.6], [-66, -6, 1.2], [-56, -16, .1]]) { const h = house(x, z, r, .85, { lit: false }); h.children[2].visible = rand() > .5; }
}
{ // grave hill — round burial mounds facing south
  for (const [x, z] of [[32, 36], [36, 34], [38, 38], [34, 40], [40, 35]]) mound(x, z, 1.3 + rand() * .6);
}
{ // shore hamlet + boats
  [[38, 56, .3], [44, 54, -.2], [32, 54, .6]].forEach(([x, z, r]) => house(x, z - 4, r, .8, { lit: true }));
  for (const [x, z] of [[36, 64], [42, 66], [30, 67]]) { const b = mesh(new THREE.BoxGeometry(3.2, .5, 1.1), M.wood, x, .25, z); b.rotation.y = rand(); }
  const banner = mesh(new THREE.PlaneGeometry(.8, 7), M.white, 38, ground(38, 58) + 3.6, 58); banner.rotation.y = .6;
}
{ // Gate of the road to Jeoseung, with a line of lanterns leading west
  gate(-78, 30, Math.PI / 2 + .3, 1.3, new THREE.MeshStandardMaterial({ color: '#2a0f12', emissive: '#4a0d10', emissiveIntensity: .6 }));
  for (let i = 0; i < 7; i++) { const x = -82 - i * 3, z = 33 + i * 2; mesh(new THREE.SphereGeometry(.35, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd9a0' }), x, ground(x, z) + 1.6, z); }
}
const forgeLight = lamp(26, 17, '#ff7a2e', 70, 30, 3);
lamp(8, 14, '#ffbf73', 45, 40, 6);
lamp(38, 53, '#ffbf73', 26, 24, 4);
const gateLight = lamp(-80, 32, '#ff3030', 60, 40, 5);

/* ---------------------------------------------------------- spirits */
const spirit = new THREE.Group(); scene.add(spirit);
function particles({ n, center, spread, ySpread = 3, color, size, rise = 0, riseH = 0, add = true }) {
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
        vec4 mv = modelViewMatrix * vec4(p,1.); gl_PointSize = size * pr * (90. / -mv.z);
        gl_Position = projectionMatrix * mv; a = .45 + .55 * sin(t*2.6 + phase*40.); if (riseH > 0.) a *= 1. - mod(t*rise + phase*riseH, riseH)/riseH; }`,
    fragmentShader: `uniform vec3 col; varying float a; void main(){ float d = length(gl_PointCoord - .5); float g = smoothstep(.5, 0., d); gl_FragColor = vec4(col * (1. + g), g * a); }`
  });
  return new THREE.Points(g, m);
}
const fx = [];
const addFx = (pts, parent = spirit) => { parent.add(pts); fx.push(pts.material); return pts; };
addFx(particles({ n: 260, center: [0, 0], spread: 200, ySpread: 6, color: '#a9d4e6', size: 1.1 }));                    // drifting wisps across the valley
addFx(particles({ n: 70, center: [-42, 4], spread: 22, ySpread: 2, color: '#56f0c2', size: 3.2 }));                     // dokkaebi fire in the marsh
addFx(particles({ n: 26, center: [54, 18], spread: 14, ySpread: 2, color: '#7fb1ff', size: 2.6 }));                     // fox-fire
addFx(particles({ n: 40, center: [-24, -28], spread: 18, ySpread: 3, color: '#dfe8ff', size: 1.6 }));                   // the weeping guide's pine forest
addFx(particles({ n: 50, center: [-84, 36], spread: 20, ySpread: 6, color: '#ff8a7a', size: 1.8 }));                    // road to Jeoseung
addFx(particles({ n: 30, center: [-62, -10], spread: 16, ySpread: 4, color: '#b9a4ff', size: 1.8 }));                   // the layered spirit's hamlet
addFx(particles({ n: 90, center: [26, 16], spread: 2.5, ySpread: .5, color: '#ff8a3a', size: 1.3, rise: 2.2, riseH: 10 }), scene); // forge embers (always)

/* Mist banks */
const mistTex = radialTexture([[0, 'rgba(200,220,230,.55)'], [.5, 'rgba(200,220,230,.18)'], [1, 'rgba(200,220,230,0)']]);
const mists = [];
for (const [x, z, s, c] of [[-20, 10, 70, '#9fb8c8'], [30, -10, 60, '#9fb8c8'], [-84, 34, 60, '#d98a80'], [44, -22, 40, '#a9c8d0'], [0, 60, 90, '#8faabb'], [-42, 4, 40, '#8fe0c0'], [-60, -12, 34, '#b9a4ff']]) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, color: c, transparent: true, opacity: .16, depthWrite: false }));
  sp.position.set(x, ground(x, z) + 3, z); sp.scale.set(s, s * .28, 1); sp.userData = { x, s }; scene.add(sp); mists.push(sp);
}

/* The imugi: a long body circling just under the lake surface */
const SEGS = 26;
const imugi = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#203a33', emissive: '#0d3a30', emissiveIntensity: .6, roughness: .4, metalness: .2 }), SEGS);
scene.add(imugi);

/* ------------------------------------------- underground & underwater */
const under = new THREE.Group(); under.visible = false; scene.add(under);
const rockMat = new THREE.MeshStandardMaterial({ color: '#3a3430', roughness: 1, flatShading: true, transparent: true, opacity: .55, side: THREE.DoubleSide });
function cave(x, z, depth, r, color, mouth) {
  const y = ground(x, z) - depth;
  const shell = mesh(new THREE.SphereGeometry(r, 14, 10), rockMat, x, y, z, under); shell.scale.y = .62;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: .85, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  glow.position.set(x, y, z); glow.scale.setScalar(r * 3.2); under.add(glow);
  if (mouth) {
    const [mx, mz] = mouth, my = ground(mx, mz);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x, y, z), new THREE.Vector3((x + mx) / 2, (y + my) / 2 - 2, (z + mz) / 2), new THREE.Vector3(mx, my + .5, mz)]);
    mesh(new THREE.TubeGeometry(curve, 30, r * .28, 8), rockMat, 0, 0, 0, under);
    mesh(new THREE.DodecahedronGeometry(r * .45, 0), new THREE.MeshBasicMaterial({ color: '#050505' }), mx, my, mz); // cave mouth, visible from the surface
  }
  return y;
}
cave(36, -50, 9, 5, '#e0703f', [36, -40]);    // the Golden Pig's den under the east peak
cave(56, 50, 4, 3.4, '#e0703f', [56, 56]);     // Jine's cave in the sea cliff
const hellY = cave(10, -46, 12, 8, '#ff3b2a'); // the hungry-ghost realm beneath the temple
{
  const embers = particles({ n: 60, center: [10, -46], spread: 9, ySpread: 3, color: '#ff6a4a', size: 2 });
  embers.position.y = hellY - ground(10, -46) - 1; under.add(embers); fx.push(embers.material);
}
{ // Mugo: a box, bones and a copper figure under the magistrate's floor
  const y = ground(8, 9) - 2.5;
  mesh(new THREE.BoxGeometry(1.4, .8, 1), M.wood, 8, y, 9, under);
  for (let i = 0; i < 6; i++) { const bn = mesh(new THREE.CylinderGeometry(.06, .06, .9, 5), M.white, 7 + rand() * 2, y - .3, 8 + rand() * 2, under); bn.rotation.set(rand() * 3, rand() * 3, Math.PI / 2); }
  mesh(new THREE.ConeGeometry(.25, .9, 6), new THREE.MeshStandardMaterial({ color: '#b87333', metalness: .6, roughness: .4 }), 9.2, y, 9.6, under);
}
// Underwater: a whirlpool where the water ghost waits, and ripples over everything below the surface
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
let xray = false;
const xrayToggle = $('#t-xray');
function setXray(on) {
  xray = on; if (xrayToggle) xrayToggle.checked = on;
  under.visible = on;
  terrainMesh.material.opacity = on ? .2 : 1; terrainMesh.material.depthWrite = !on;
  forestMeshes.forEach(f => f.visible = !on);
  waterMat.uniforms.alpha.value = on ? .45 : .93;
}
xrayToggle?.addEventListener('change', () => setXray(xrayToggle.checked));

/* Painted sprites stand in the world where their stories happen */
const loader = new THREE.TextureLoader();
const worldSprites = [];
for (const e of ENTITIES) {
  if (!e.sprite || !PLACES[e.id] || PLACES[e.id][0] === null) continue;
  const [x, z] = PLACES[e.id];
  const tex = loader.load(e.sprite); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: .92, depthWrite: false }));
  const s = e.id === 'golden-pig' || e.id === 'bulgasari' ? 5 : 6.5;
  sp.scale.set(s, s, 1); sp.center.set(.5, 0);
  if (PLACES[e.id][3] === 'under') { sp.position.set(x, ground(x, z) - (PLACES[e.id][4] || 3) - 2.4, z); under.add(sp); }
  else { sp.position.set(x + 3.2, ground(x, z) + .1, z + 1.5); scene.add(sp); }
  worldSprites.push(sp);
}

/* ------------------------------------------------------------ markers */
const orbTex = radialTexture([[0, 'rgba(255,255,255,1)'], [.18, 'rgba(255,255,255,.95)'], [.4, 'rgba(255,255,255,.3)'], [1, 'rgba(255,255,255,0)']]);
const markers = [];
for (const e of ENTITIES) {
  const pl = PLACES[e.id]; if (!pl) continue;
  let pos;
  if (pl[0] === null) pos = e.id === 'yoseong' ? COMET_POS.clone().add(new THREE.Vector3(0, -30, 0)) : MOON_DIR.clone().multiplyScalar(700).add(dogRight.clone().multiplyScalar(-46)).add(new THREE.Vector3(0, -20, 0));
  else if (pl[3] === 'water') pos = new THREE.Vector3(pl[0], Math.min(H(pl[0], pl[1]) + .9, -1), pl[1]);
  else if (pl[3] === 'under') pos = new THREE.Vector3(pl[0], ground(pl[0], pl[1]) - (pl[4] || 3), pl[1]);
  else pos = new THREE.Vector3(pl[0], ground(pl[0], pl[1]) + 6.5, pl[1]);
  const layer = pl[3];
  const anchor = layer === 'water' ? new THREE.Vector3(pos.x, 3.2, pos.z) : layer === 'under' ? new THREE.Vector3(pos.x, ground(pos.x, pos.z) + 2.4, pos.z) : pos.clone();
  const color = new THREE.Color(e.color);
  const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: orbTex, color, transparent: true, depthWrite: false, depthTest: layer === 'surface' || layer === 'sky', blending: THREE.AdditiveBlending, fog: pl[0] !== null }));
  orb.position.copy(pos); orb.scale.setScalar(pl[0] === null ? 26 : 3.6); orb.userData.id = e.id; scene.add(orb);
  let beam = null;
  if (layer === 'surface') {
    beam = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 6.5, 6, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false }));
    beam.position.set(pos.x, pos.y - 3.25, pos.z); scene.add(beam);
  }
  const pin = document.createElement('button');
  pin.className = 'map-pin'; pin.type = 'button'; pin.style.setProperty('--c', e.color);
  const badge = { water: '≈ ' + t('underwater'), under: '↓ ' + t('underground'), sky: '↑ ' + t('sky') }[layer];
  pin.innerHTML = `<span class="pl">${badge ? `<span class="lyr">${badge}</span>` : ''}${e.name}<span class="ko">${e.ko}</span></span>`;
  pin.setAttribute('aria-label', `${e.name}: ${PLACE_NAMES[e.id] || pl[2]}`);
  pin.addEventListener('click', ev => { ev.stopPropagation(); select(e.id); });
  labelsEl.append(pin);
  markers.push({ e, pos, anchor, layer, orb, beam, pin, place: PLACE_NAMES[e.id] || pl[2], seed: Math.random() * 10, visible: true });
}
const regionEls = REGIONS.map(([x, z, name, ko]) => {
  const el = document.createElement('div'); el.className = 'map-region'; el.innerHTML = REGION_NAMES ? `${ko}<small>${name}</small>` : `${name}<small>${ko}</small>`; labelsEl.append(el);
  return { el, pos: new THREE.Vector3(x, ground(x, z) + 14, z) };
});

/* ----------------------------------------------------------- controls */
const target = new THREE.Vector3(2, 6, -2), want = { target: target.clone(), r: 175, theta: 0.1, phi: 1.12 };
const cur = { r: 260, theta: -.5, phi: .7 };
let flying = null;
function camUpdate(dt) {
  const k = 1 - Math.pow(.0015, dt);
  target.lerp(want.target, k);
  cur.r += (want.r - cur.r) * k; cur.theta += (want.theta - cur.theta) * k; cur.phi += (want.phi - cur.phi) * k;
  camera.position.set(target.x + cur.r * Math.sin(cur.phi) * Math.sin(cur.theta), target.y + cur.r * Math.cos(cur.phi), target.z + cur.r * Math.sin(cur.phi) * Math.cos(cur.theta));
  const minY = Math.max(ground(camera.position.x, camera.position.z), 0) + 3;
  if (camera.position.y < minY + 4) want.phi = Math.max(.3, want.phi - .015); // ease upward instead of snapping
  if (camera.position.y < minY) camera.position.y = minY;
  camera.lookAt(target);
}
const smoothGround = (x, z) => { let h = 0; for (const [dx, dz] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]]) h += Math.max(ground(x + dx, z + dz), 0); return h / 5; };
const R_MIN = 18, R_MAX = 280;
const canvas = renderer.domElement;
const pointers = new Map();
let dragMode = null, last = null, moved = 0, pinchD = 0;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]);
  dragMode = (e.button === 2 || e.shiftKey || pointers.size === 2) ? 'pan' : 'rotate'; last = [e.clientX, e.clientY]; moved = 0;
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchD = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  stopTour(false); autoOrbit.checked && (autoOrbit.checked = false);
});
canvas.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) { hover(e); return; }
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinchD) want.r = clamp(want.r * pinchD / d, R_MIN, R_MAX); pinchD = d;
  }
  const dx = e.clientX - last[0], dy = e.clientY - last[1]; last = [e.clientX, e.clientY]; moved += Math.abs(dx) + Math.abs(dy);
  if (dragMode === 'rotate' && pointers.size === 1) { want.theta -= dx * .005; want.phi = clamp(want.phi - dy * .004, .22, 1.38); }
  else {
    const s = want.r * .0016, f = new THREE.Vector3(Math.sin(want.theta), 0, Math.cos(want.theta)), rgt = new THREE.Vector3(f.z, 0, -f.x);
    want.target.addScaledVector(rgt, -dx * s).addScaledVector(f, -dy * s);
    want.target.x = clamp(want.target.x, -110, 110); want.target.z = clamp(want.target.z, -90, 90);
    want.target.y = smoothGround(want.target.x, want.target.z) + 2;
  }
});
const endPointer = e => { pointers.delete(e.pointerId); if (!pointers.size) { if (moved < 6 && e.type === 'pointerup') click(e); dragMode = null; } pinchD = 0; };
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', e => { e.preventDefault(); want.r = clamp(want.r * Math.exp(clamp(e.deltaY, -120, 120) * .0012), R_MIN, R_MAX); }, { passive: false });
// double-click anywhere on the land to centre the view there
canvas.addEventListener('dblclick', e => {
  const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(terrainMesh)[0]; if (!hit) return;
  want.target.set(hit.point.x, Math.max(hit.point.y, 0) + 1, hit.point.z); want.r = Math.min(want.r, 70);
});

/* ------------------------------------------------- view controls (on-screen + keyboard) */
const OVERVIEW = { target: new THREE.Vector3(2, 6, -2), r: 175, theta: .1, phi: 1.12 };
function goOverview() {
  want.target.copy(OVERVIEW.target); want.r = OVERVIEW.r; want.theta = OVERVIEW.theta; want.phi = OVERVIEW.phi;
}
const nav = document.createElement('div');
nav.className = 'map-panel map-nav'; nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', t('viewControls'));
nav.innerHTML = `<button data-nav="rotl" title="${t('turnLeft')} (←)" aria-label="${t('turnLeft')}">⟲</button>
<button data-nav="north" class="compass" title="${t('faceNorth')}" aria-label="${t('faceNorth')}"><span>N</span></button>
<button data-nav="rotr" title="${t('turnRight')} (→)" aria-label="${t('turnRight')}">⟳</button>
<span class="sep"></span>
<button data-nav="in" title="${t('zoomIn')} (+)" aria-label="${t('zoomIn')}">+</button>
<button data-nav="out" title="${t('zoomOut')} (−)" aria-label="${t('zoomOut')}">−</button>
<span class="sep"></span>
<button data-nav="home" title="${t('wholeValley')} (Home)" aria-label="${t('wholeValley')}">⌂</button>`;
document.querySelector('.map-ui').append(nav);
const compassNeedle = nav.querySelector('.compass span');
function navDo(k) {
  autoOrbit.checked = false;
  if (k === 'rotl') want.theta -= Math.PI / 4;
  if (k === 'rotr') want.theta += Math.PI / 4;
  if (k === 'north') want.theta = Math.round(want.theta / (Math.PI * 2)) * Math.PI * 2;
  if (k === 'in') want.r = clamp(want.r * .7, R_MIN, R_MAX);
  if (k === 'out') want.r = clamp(want.r / .7, R_MIN, R_MAX);
  if (k === 'up') want.phi = clamp(want.phi - .12, .22, 1.38);
  if (k === 'down') want.phi = clamp(want.phi + .12, .22, 1.38);
  if (k === 'home') { closeCard(); goOverview(); }
}
nav.addEventListener('click', e => { const b = e.target.closest('[data-nav]'); if (b) navDo(b.dataset.nav); });
addEventListener('keydown', e => {
  if (e.target.closest('input, select, textarea')) return;
  const k = { ArrowLeft: 'rotl', ArrowRight: 'rotr', ArrowUp: 'up', ArrowDown: 'down', '+': 'in', '=': 'in', '-': 'out', _: 'out', Home: 'home', n: 'north', N: 'north' }[e.key];
  if (k) { e.preventDefault(); navDo(k); }
  if (e.key === 'Escape') closeCard();
});

/* Keep the focused spot centred in the free space between the side panels and the card */
let viewShift = 0;
function shiftWanted() {
  const w = host.clientWidth; if (w < 860) return 0;
  const left = 20 + (document.querySelector('.map-layers')?.offsetWidth || 0) + 12;
  const right = w - (card.classList.contains('is-open') ? card.offsetWidth + 32 : 20);
  return w / 2 - (left + right) / 2;
}

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(e) {
  const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(markers.filter(m => m.visible).map(m => m.orb))[0];
  return hit?.object.userData.id;
}
function hover(e) { canvas.style.cursor = pick(e) ? 'pointer' : ''; }
function click(e) { const id = pick(e); if (id) select(id); }

/* ---------------------------------------------------------- selection */
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let tour = null;
function select(id, { fly = true } = {}) {
  const m = markers.find(x => x.e.id === id); if (!m) return;
  markers.forEach(x => x.pin.classList.toggle('is-active', x === m));
  if (fly) {
    if (m.e.id === 'bulgae') { want.target.set(0, 20, -40); want.r = 120; want.theta = .05; want.phi = 1.32; }
    else if (m.e.id === 'yoseong') { want.target.set(140, 110, -57); want.r = 150; want.theta = -1.18; want.phi = 1.62; }
    else if (m.layer === 'under' || m.layer === 'water') { setXray(true); want.target.copy(m.pos); want.r = m.layer === 'under' ? 40 : 30; want.phi = 1.0; }
    else { want.target.set(m.pos.x, m.pos.y - 3.5, m.pos.z); want.r = 52; want.phi = .82; }
    want.theta = cur.theta; // keep facing the same way: no disorienting spins
  }
  const e = m.e;
  const media = e.img ? `<div class="mc-media" style="background-image:url(${e.img})"></div>` : `<div class="mc-media"><div class="seal-art" style="--c:${e.color}">${e.seal}</div></div>`;
  const tourNav = tour ? `<p class="mc-place" style="margin-top:.8rem">${t('journeyStop', { n: tour.j.number, i: tour.i + 1, total: tour.j.stops.length })}</p><div class="mc-actions" style="margin-top:.4rem"><button class="btn" data-tour="-1" ${tour.i === 0 ? 'disabled' : ''}>← ${t('prev')}</button><button class="btn btn-primary" data-tour="1">${tour.i + 1 === tour.j.stops.length ? t('finish') : t('nextStop') + ' →'}</button></div>` : '';
  card.innerHTML = `<button class="close" aria-label="${t('close')}">×</button>${media}<div class="mc-body"><span class="class-tag" style="--c:${e.color}">${esc(e.className)} · ${esc(e.subtype)}</span><h2>${esc(e.name)} <span class="ko" lang="ko">${esc(e.ko)}</span></h2><p class="mc-place">◆ ${esc(m.place)}</p><p class="tagline">${esc(e.tagline)}</p><p>${esc(e.summary)}</p><div class="mc-actions"><a class="btn btn-primary" href="${P}/entries/${e.id}/">${t('readEntry')}</a></div>${tourNav}</div>`;
  card.classList.add('is-open');
  history.replaceState(null, '', `#${id}`);
}
function closeCard() { card.classList.remove('is-open'); markers.forEach(x => x.pin.classList.remove('is-active')); stopTour(true); history.replaceState(null, '', location.pathname); }
card.addEventListener('click', ev => {
  if (ev.target.closest('.close')) closeCard();
  const t = ev.target.closest('[data-tour]'); if (t && tour) stepTour(+t.dataset.tour);
});

/* ------------------------------------------------------ journey routes */
const routeSelect = $('#route-select'), walkBtn = $('#route-walk'), routeNote = $('#route-note');
let routeObj = null, routeSpark = null, routeCurve = null;
function showRoute(jid) {
  if (routeObj) { scene.remove(routeObj, routeSpark); routeObj.geometry.dispose(); routeObj = routeSpark = routeCurve = null; }
  const j = JOURNEYS.find(x => x.id === jid); walkBtn.disabled = !j;
  markers.forEach(m => m.pin.style.opacity = '');
  if (!j) { routeNote.textContent = t('routeNote'); return; }
  const pts = j.stops.map(id => markers.find(m => m.e.id === id)).filter(Boolean).filter(m => m.layer !== 'sky').map(m => m.layer === 'surface' ? m.pos.clone().setY(m.pos.y - 4) : m.anchor.clone().setY(Math.max(ground(m.anchor.x, m.anchor.z), .5)));
  const dense = [];
  for (let i = 0; i < pts.length - 1; i++) for (let t = 0; t < 1; t += .1) { const p = pts[i].clone().lerp(pts[i + 1], t); p.y = Math.max(ground(p.x, p.z), .5) + 2.2 + Math.sin(t * Math.PI) * 4; dense.push(p); }
  dense.push(pts.at(-1));
  routeCurve = new THREE.CatmullRomCurve3(dense);
  routeObj = new THREE.Mesh(new THREE.TubeGeometry(routeCurve, 300, .28, 6), new THREE.MeshBasicMaterial({ color: '#e6b46e', transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false }));
  routeSpark = new THREE.Sprite(new THREE.SpriteMaterial({ map: orbTex, color: '#ffe2a8', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  routeSpark.scale.setScalar(5); scene.add(routeObj, routeSpark);
  markers.forEach(m => m.pin.style.opacity = j.stops.includes(m.e.id) ? '' : '.25');
  routeNote.innerHTML = `${t('nStops', { n: j.stops.length })}: ${j.stops.map(id => esc(byId.get(id)?.name || id)).join(' → ')}. <a href="${P}/journeys/${j.id}/">${t('readJourney')}</a>`;
  want.target.set(0, 4, 4); want.r = 200; want.phi = .75;
}
routeSelect.addEventListener('change', () => { stopTour(false); showRoute(routeSelect.value); });
walkBtn.addEventListener('click', () => { const j = JOURNEYS.find(x => x.id === routeSelect.value); if (j) { tour = { j, i: 0 }; select(j.stops[0]); } });
$('#route-reset').addEventListener('click', () => { stopTour(true); routeSelect.value = ''; showRoute(''); closeCard(); goOverview(); });
function stepTour(d) {
  tour.i += d;
  if (tour.i >= tour.j.stops.length) { const j = tour.j; stopTour(true); card.innerHTML = `<button class="close" aria-label="${t('close')}">×</button><div class="mc-body"><p class="eyebrow">${t('routeComplete')}</p><h2>${esc(j.title)}</h2><p>${t('routeDone', { n: j.number })}</p><div class="mc-actions"><a class="btn btn-primary" href="${P}/journeys/${j.id}/">${t('takeJourney')}</a></div></div>`; return; }
  select(tour.j.stops[tour.i]);
}
function stopTour(closeCard) { tour = null; if (closeCard) card.classList.remove('is-open'); }

/* ------------------------------------------------------------ layers */
const layerState = {};
document.querySelectorAll('[data-layer]').forEach(cb => {
  layerState[cb.dataset.layer] = cb.checked;
  cb.addEventListener('change', () => { layerState[cb.dataset.layer] = cb.checked; markers.forEach(m => { m.visible = layerState[m.e.class]; m.orb.visible = m.visible; if (m.beam) m.beam.visible = m.visible; }); });
});
const spiritToggle = $('#t-spirit'), labelToggle = $('#t-labels'), autoOrbit = $('#t-rotate');
spiritToggle.addEventListener('change', () => { spirit.visible = spiritToggle.checked; worldSprites.forEach(s => s.visible = spiritToggle.checked); });
labelToggle.addEventListener('change', () => regionEls.forEach(r => r.el.style.display = labelToggle.checked ? '' : 'none'));

/* --------------------------------------------------------- frame loop */
const proj = new THREE.Vector3(), dummy = new THREE.Object3D();
let lastT = performance.now(), started = false;
function resize() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(host); resize();

function frame(now) {
  const dt = Math.min(.05, (now - lastT) / 1000); lastT = now; const t = now / 1000;
  if (autoOrbit.checked && !reduceMotion) want.theta += dt * .05;
  camUpdate(dt);
  {
    const w0 = host.clientWidth, h0 = host.clientHeight;
    viewShift += (shiftWanted() - viewShift) * Math.min(1, dt * 6);
    if (Math.abs(viewShift) > .5) camera.setViewOffset(w0, h0, viewShift, 0, w0, h0); else camera.clearViewOffset();
    compassNeedle.style.transform = `rotate(${cur.theta}rad)`;
  }
  for (const m of fx) m.uniforms.time.value = t;
  waterMat.uniforms.time.value = t;
  scene.children.forEach(c => c.material?.uniforms?.time && (c.material.uniforms.time.value = t));

  // eclipse: every 60 s the fire dog crosses the moon
  const cyc = (t % 60) / 60, e = sstep(.08, .16, cyc) * (1 - sstep(.2, .28, cyc));
  const off = (cyc - .18) * 520;
  dog.position.copy(dogRight).multiplyScalar(off);
  const cover = clamp(1 - Math.abs(off) / 44, 0, 1);
  moonLight.intensity = 2.4 * (1 - cover * .7); moonGlow.material.opacity = .55 * (1 - cover * .75); waterMat.uniforms.eclipse.value = cover;
  dog.visible = Math.abs(off) < 70 && e >= 0;

  forgeLight.intensity = 60 + Math.sin(t * 13) * 10 + Math.sin(t * 7.3) * 12;
  gateLight.intensity = 50 + Math.sin(t * 1.7) * 20;
  mists.forEach((m, i) => { m.position.x = m.userData.x + Math.sin(t * .05 + i) * 6; });

  // imugi
  for (let i = 0; i < SEGS; i++) {
    const a = t * .25 - i * .13, rr = 7 + Math.sin(a * 2.3) * 1.2;
    const y = -1.1 + Math.max(0, Math.sin(t * .35)) * .9 * Math.sin(i * .5 + t) + Math.sin(i * .6 - t * 2) * .2;
    dummy.position.set(46 + Math.cos(a) * rr, y, -22 + Math.sin(a) * rr);
    const s = .9 * (1 - i / SEGS * .75) * (i === 0 ? 1.25 : 1); dummy.scale.set(s, s * .8, s); dummy.updateMatrix(); imugi.setMatrixAt(i, dummy.matrix);
  }
  imugi.instanceMatrix.needsUpdate = true; imugi.visible = spirit.visible;

  whirl.rotation.z = -t * 1.4;
  for (const r of ripples) { const ph = ((t * .45 + r.userData.k * .5) % 1); r.scale.setScalar(1 + ph * 3.5); r.material.opacity = (1 - ph) * .6; }
  if (routeSpark && routeCurve) routeSpark.position.copy(routeCurve.getPointAt((t * .06) % 1));

  // markers + labels
  const w = host.clientWidth, h = host.clientHeight;
  for (const m of markers) {
    const bob = Math.sin(t * 1.6 + m.seed) * .35;
    if (m.layer === 'under') { m.orb.position.copy(xray ? m.pos : m.anchor); m.orb.scale.setScalar(xray ? 4.4 : 2.2); }
    else if (m.layer === 'water') m.orb.position.set(m.pos.x, m.pos.y + bob * .5, m.pos.z);
    else if (m.layer === 'surface') m.orb.position.y = m.pos.y + bob;
    m.orb.material.opacity = .75 + Math.sin(t * 2.4 + m.seed) * .25;
    if (m.layer === 'water' || (m.layer === 'under' && !xray)) proj.copy(m.anchor); else proj.copy(m.orb.position);
    proj.y += m.layer === 'sky' ? 14 : 1.4; proj.project(camera);
    const off2 = proj.z > 1 || !m.visible || Math.abs(proj.x) > 1.1 || Math.abs(proj.y) > 1.1;
    m.pin.classList.toggle('is-off', off2);
    if (!off2) {
      m.pin.style.transform = `translate(${(proj.x * .5 + .5) * w}px, ${(-proj.y * .5 + .5) * h}px) translate(-50%, -100%)`;
      const dist = camera.position.distanceTo(m.orb.position);
      m.pin.classList.toggle('is-far', dist > 135 && !m.pin.classList.contains('is-active') && m.layer !== 'sky');
      m.pin.style.zIndex = String(1000 - Math.round(dist));
    }
  }
  for (const r of regionEls) {
    proj.copy(r.pos).project(camera);
    const hide = proj.z > 1 || cur.r < 60;
    r.el.style.opacity = hide ? '0' : '1';
    r.el.style.transform = `translate(${(proj.x * .5 + .5) * w}px, ${(-proj.y * .5 + .5) * h}px) translate(-50%, -50%)`;
  }
  renderer.render(scene, camera);
  if (!started) { started = true; loading.classList.add('is-done'); const id = location.hash.slice(1); if (byId.has(id)) setTimeout(() => select(id), 600); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
addEventListener('hashchange', () => { const id = location.hash.slice(1); if (byId.has(id)) select(id); });
