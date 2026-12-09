/* Convert a Sculta --scene GLB into the valley's kit format (same layout as static/models/valley-assets.*).
   Parts named <asset>__<n> are merged into one asset; materials whose name starts with GLOW go to the glow part.
   Output geometry is non-indexed, flat-shaded, base at y=0 and centred on x/z.
     node tools/scene_test/glb2kit.cjs tools/scene_test/props.glb static/models/test-assets            */
const fs = require('fs');
const [, , inFile, outBase] = process.argv;
const buf = fs.readFileSync(inFile);
const jsonLen = buf.readUInt32LE(12), gltf = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
const binStart = 20 + jsonLen + 8, BIN = buf.slice(binStart);

const COMP = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array };
const NC = { SCALAR: 1, VEC3: 3, VEC4: 4, VEC2: 2 };
function acc(i) {
  const a = gltf.accessors[i], bv = gltf.bufferViews[a.bufferView], T = COMP[a.componentType];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0), n = a.count * NC[a.type];
  return new T(BIN.buffer.slice(BIN.byteOffset + off, BIN.byteOffset + off + n * T.BYTES_PER_ELEMENT));
}
const lin2srgb = c => Math.round(255 * Math.min(1, c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055));

// node world matrices (Sculta exports flat nodes; handle TRS + matrix + children anyway)
function mat4(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const xf = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

const assets = {};   // name -> { main: [tris...], glow: [...] }  tri = [p0,p1,p2,rgb]
function visit(ni, parent) {
  const n = gltf.nodes[ni], m = parent ? mul(parent, mat4(n)) : mat4(n);
  if (n.mesh !== undefined) {
    const name = (n.name || gltf.meshes[n.mesh].name || 'part').split('__')[0];
    const A = assets[name] ||= { main: [], glow: [] };
    for (const pr of gltf.meshes[n.mesh].primitives) {
      const P = acc(pr.attributes.POSITION), I = pr.indices !== undefined ? acc(pr.indices) : [...Array(P.length / 3).keys()];
      const mt = gltf.materials?.[pr.material] || {}, bc = mt.pbrMetallicRoughness?.baseColorFactor || [.8, .8, .8, 1];
      const glow = /^GLOW/i.test(mt.name || '') || (mt.emissiveFactor && Math.max(...mt.emissiveFactor) > .05);
      const rgb = bc.slice(0, 3).map(lin2srgb);
      for (let i = 0; i < I.length; i += 3) {
        const v = [0, 1, 2].map(k => xf(m, [P[I[i + k] * 3], P[I[i + k] * 3 + 1], P[I[i + k] * 3 + 2]]));
        (glow ? A.glow : A.main).push([...v, rgb]);
      }
    }
  }
  (n.children || []).forEach(c => visit(c, m));
}
(gltf.scenes[gltf.scene || 0].nodes).forEach(i => visit(i));

const pos = [], nor = [], col = [], meta = { version: 1, vertices: 0, assets: {} };
for (const [name, A] of Object.entries(assets).sort()) {
  const all = [...A.main, ...A.glow].flatMap(t => t.slice(0, 3));
  const mn = [0, 1, 2].map(k => Math.min(...all.map(p => p[k]))), mx = [0, 1, 2].map(k => Math.max(...all.map(p => p[k])));
  const off = [-(mn[0] + mx[0]) / 2, -mn[1], -(mn[2] + mx[2]) / 2];
  const rec = { size: mx.map((v, k) => +(v - mn[k]).toFixed(3)), min: [mn[0] + off[0], 0, mn[2] + off[2]].map(v => +v.toFixed(3)) };
  for (const part of ['main', 'glow']) {
    if (!A[part].length) continue;
    rec[part] = [pos.length / 3, A[part].length * 3];
    for (const [a, b, c, rgb] of A[part]) {
      const [p0, p1, p2] = [a, b, c].map(p => p.map((v, k) => v + off[k]));
      const u = p1.map((v, k) => v - p0[k]), w = p2.map((v, k) => v - p0[k]);
      let nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const l = Math.hypot(...nn) || 1; nn = nn.map(v => Math.round(v / l * 127));
      for (const p of [p0, p1, p2]) { pos.push(...p); nor.push(...nn); col.push(...rgb); }
    }
  }
  meta.assets[name] = rec;
}
const n = pos.length / 3; meta.vertices = n;
const pad = (4 - (n * 3) % 4) % 4, out = Buffer.alloc(n * 12 + n * 3 + pad + n * 3);
Buffer.from(new Float32Array(pos).buffer).copy(out, 0);
Buffer.from(new Int8Array(nor).buffer).copy(out, n * 12);
Buffer.from(new Uint8Array(col).buffer).copy(out, n * 12 + n * 3 + pad);
fs.writeFileSync(outBase + '.bin', out); fs.writeFileSync(outBase + '.json', JSON.stringify(meta));
console.log(`${Object.keys(meta.assets).length} assets, ${n / 3} triangles, ${(out.length / 1024).toFixed(0)} KB`);
for (const [k, a] of Object.entries(meta.assets)) console.log(' ', k.padEnd(13), a.size.map(v => v.toFixed(1)).join(' x '), a.glow ? '(glow)' : '');
