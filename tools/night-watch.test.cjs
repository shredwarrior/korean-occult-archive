// Run from the repository root with node --test tools/night-watch.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { assets, animation, vertices } = require('../static/models/watch.json');

test('the Blender buffers match loadKit and contain contiguous triangles', () => {
  const data = readFileSync(require.resolve('../static/models/watch.bin'));
  assert.equal(data.length, vertices * 18 + (4 - vertices * 3 % 4) % 4);
  let next = 0;
  for (const [name, asset] of Object.entries(assets)) {
    assert.ok(asset.size.every(n => Number.isFinite(n) && n > 0), name);
    for (const span of [asset.main, asset.glow].filter(Boolean)) {
      const [start, count] = span;
      assert.equal(start, next, name);
      assert.ok(count > 0 && count % 3 === 0, name);
      next += count;
    }
  }
  assert.equal(next, vertices);
  for (let offset = 0; offset < vertices * 12; offset += 4) {
    assert.ok(Number.isFinite(data.readFloatLE(offset)));
  }
});

test('every articulated part moves and returns to its initial rotation', () => {
  for (const name of ['fox_face','mimic_face','mimic_jaw','mimic_tail','wing0','wing1',
    ...Array.from({length:9}, (_,i) => 'brush'+i)]) {
    const { parent, pivot, keys, duration } = animation[name];
    assert.ok(assets[parent] && assets[name], name);
    assert.ok(pivot.length === 3 && pivot.every(Number.isFinite));
    assert.equal(keys.length, duration * 8 + 1);
    assert.ok(keys[0].every((v,i) => v === keys.at(-1)[i]), name);
    assert.ok(keys.some(q => q.some((v,i) => Math.abs(v-keys[0][i]) > .01)), name);
    for (const q of keys) assert.ok(Math.abs(1 - Math.hypot(...q)) < .0001, name);
  }
});
