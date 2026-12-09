// Bake the valley terrain offline into a high-definition mesh the map just loads.
//   node tools/bake_terrain.mjs [step=0.5]   →  static/models/terrain.json + terrain.bin
// The height field H() is lifted straight out of static/js/valley.js, so props placed with ground() still sit on the land.
// The bake adds what is too slow to do in the browser: twice-finer grid, rock detail on the mountains, strata on cliffs,
// baked cavity shading (valleys darker, ridges lighter), wet riverbanks, shore foam and richer field colour.
// terrain.bin = Uint16 heights (quantised to [hmin, hmax]) row by row, then Uint8 sRGB colours, then Uint8 splat weights ×4. Normals are computed on load.
import fs from 'node:fs';

const STEP = +(process.argv[2] || .6);
const src = fs.readFileSync(new URL('../static/js/valley.js', import.meta.url), 'utf8');
const a = src.indexOf('const PATHS = ['), b = src.indexOf('const ground =');
const WS = +src.match(/const WS = ([\d.]+)/)[1];
const T = new Function('WS', src.slice(a, b) + '; return { H, BOARD, PATHS, RIVER, riverDist, pathDist, fbm, vnoise, sstep, clamp, lerp };')(WS);
const { H, BOARD, riverDist, pathDist, fbm, vnoise, sstep, clamp } = T;

const NX = Math.round((BOARD.x1 - BOARD.x0) / STEP) + 1, NZ = Math.round((BOARD.z1 - BOARD.z0) / STEP) + 1, N = NX * NZ;
const X = i => BOARD.x0 + (i % NX) * STEP, Z = i => BOARD.z0 + Math.floor(i / NX) * STEP;

// ridged noise for crags: sharp crests, only where the land is high
const ridged = (x, z) => { let f = 0, a = .5, s = 1; for (let i = 0; i < 4; i++) { f += a * (1 - Math.abs(vnoise(x * s, z * s) * 2 - 1)) ** 2; s *= 2.1; a *= .5; } return f; };
const hs = new Float32Array(N), base = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const x = X(i), z = Z(i), h = H(x, z); base[i] = h;
  hs[i] = h + sstep(12, 30, h) * (ridged(x * .09, z * .09) - .35) * 2.2;          // crags on the high ground only (props stay below)
}
const hAt = (ix, iz) => hs[clamp(iz, 0, NZ - 1) * NX + clamp(ix, 0, NX - 1)];

const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255].map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
const K = Object.fromEntries(Object.entries({
  sand: '#6f6649', grass: '#3f5b36', grass2: '#4b6a38', forest: '#26402b', rock: '#5f665f', rock2: '#4a4d4a', strata: '#6d6252', snow: '#a9b0aa',
  bed: '#1f2d31', wet: '#2c3428', reed: '#57603a', road: '#6e5f45', paddyA: '#4d6236', paddyB: '#6a6a3c', water: '#3d5a50', bund: '#3a3a26',
  moss: '#33502f', foam: '#8c938a', flower: '#8a6a4a',
}).map(([k, v]) => [k, hex(v)]));
const mix = (c, d, t) => { t = clamp(t, 0, 1); c[0] += (d[0] - c[0]) * t; c[1] += (d[1] - c[1]) * t; c[2] += (d[2] - c[2]) * t; return c; };

const col = new Uint8Array(N * 3), splat = new Uint8Array(N * 4), c = [0, 0, 0];   // splat: rock, path earth, wet mud, forest floor (grass = the rest)
for (let i = 0; i < N; i++) {
  const ix = i % NX, iz = Math.floor(i / NX), x = X(i), z = Z(i), h = hs[i];
  const slope = Math.hypot(hAt(ix + 1, iz) - hAt(ix - 1, iz), hAt(ix, iz + 1) - hAt(ix, iz - 1)) / (2 * STEP);
  const cav = (hAt(ix + 2, iz) + hAt(ix - 2, iz) + hAt(ix, iz + 2) + hAt(ix, iz - 2)) / 4 - h;   // >0 in hollows, <0 on crests
  const n = fbm(x * .08, z * .08), n2 = fbm(x * .4 + 7, z * .4), vd = Math.hypot(x / WS - 8, z / WS - 12), rd = riverDist(x, z);
  c.splice(0, 3, ...K.grass);
  if (h < -.2) { c.splice(0, 3, ...K.bed); mix(c, K.moss, n2 * .25); }
  else if (h < 1) { c.splice(0, 3, ...K.sand); mix(c, K.moss, n * .3); mix(c, K.foam, (1 - sstep(.05, .5, h)) * .5 * n2); }
  else if (h > 36) { c.splice(0, 3, ...K.rock); mix(c, K.snow, sstep(36, 44, h) * (.6 + n2 * .4) - slope * .15); }
  else if (slope > .85 || h > 26) {
    c.splice(0, 3, ...K.rock); mix(c, K.rock2, n2);
    mix(c, K.strata, (Math.sin(h * 2.2 + n * 6) * .5 + .5) * sstep(.8, 1.6, slope) * .6);        // bands on cliff faces
    mix(c, K.forest, (1 - sstep(.85, 1.3, slope)) * .5);
  }
  else if (h > 6) { c.splice(0, 3, ...K.forest); mix(c, K.grass, n * .5); mix(c, K.moss, n2 * .3); }
  else if (vd > 15 && vd < 31 && z > -4 && h < 4.5 && rd > 9) {                                    // paddies with standing water
    const fx = x / 5.5 + fbm(z * .1, 3) * .6, fz = z / 4.5, cx = Math.floor(fx), cz = Math.floor(fz);
    c.splice(0, 3, ...((cx + cz) % 2 ? K.paddyA : K.paddyB)); mix(c, K.water, hash(cx, cz) * .45); mix(c, K.grass, n2 * .2);
    if (fx - cx < .08 || fz - cz < .1) c.splice(0, 3, ...K.bund);
  } else { c.splice(0, 3, ...K.grass); mix(c, K.grass2, n2); mix(c, K.moss, n * .4); if (n2 > .72 && vd < 40) mix(c, K.flower, .35); }
  if (Math.hypot(x / WS + 42, z / WS - 4) < 14 && h > .3) mix(c, K.reed, .7);
  if (h > -.2 && h < 3) mix(c, K.wet, (1 - sstep(2.4, 5.5, rd)) * .6);                              // dark wet banks
  const pd = h > 26 ? 9 : pathDist(x, z);
  if (pd < 1.6 && h > .2) { mix(c, K.road, (1 - sstep(.5, 1.5, pd)) * .85); mix(c, K.sand, (1 - sstep(0, .5, pd)) * .2 * n2); }
  const shade = (.86 + n * .22 + (n2 - .5) * .12) * clamp(1 - cav * .35, .62, 1.18);
  const wR = clamp(sstep(.7, 1.3, slope) + sstep(24, 32, h), 0, 1);
  const wE = h > .2 && h < 26 ? (1 - sstep(.6, 1.8, pd)) * (1 - wR) : 0;
  const wM = (h < 1.4 ? 1 - sstep(-.2, 1.4, h) : 0) + (h > -.2 && h < 3 ? (1 - sstep(2.4, 5.5, rd)) * .7 : 0);
  const wF = h > 5 && h < 30 ? sstep(5, 9, h) * (1 - wR) * (1 - wE) : 0;
  [wR, wE, clamp(wM, 0, 1) * (1 - wR), wF].forEach((w, k) => splat[i * 4 + k] = Math.round(clamp(w, 0, 1) * 255));
  for (let k = 0; k < 3; k++) { const v = clamp(c[k] * shade, 0, 1); col[i * 3 + k] = Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)); }
}
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }

let hmin = Infinity, hmax = -Infinity; for (const h of hs) { hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); }
const q = new Uint16Array(N); for (let i = 0; i < N; i++) q[i] = Math.round((hs[i] - hmin) / (hmax - hmin) * 65535);
const out = new URL('../static/models/', import.meta.url);
fs.writeFileSync(new URL('terrain.bin', out), Buffer.concat([Buffer.from(q.buffer), Buffer.from(col.buffer), Buffer.from(splat.buffer)]));
fs.writeFileSync(new URL('terrain.json', out), JSON.stringify({ version: 1, nx: NX, nz: NZ, step: STEP, x0: BOARD.x0, z0: BOARD.z0, hmin: +hmin.toFixed(4), hmax: +hmax.toFixed(4) }));
console.log(`terrain ${NX}×${NZ} (${(N * 2 / 1e3).toFixed(0)}k triangles), ${((N * 5) / 1e6).toFixed(2)} MB`);
