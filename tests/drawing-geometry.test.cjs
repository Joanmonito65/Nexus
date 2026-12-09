const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'drawing-geometry.js'), 'utf8');
const geometry = (() => {
  const window = {};
  vm.runInNewContext(source, vm.createContext({ window }), { filename: 'drawing-geometry.js' });
  return window.NEXUSDrawingGeometry;
})();

test('zoom stays within the supported viewport range', () => {
  assert.equal(geometry.clampZoom(0), 10);
  assert.equal(geometry.clampZoom(137.6), 138);
  assert.equal(geometry.clampZoom(500), 300);
});

test('crop values remain inside the image and retain a useful visible area', () => {
  assert.deepEqual({ ...geometry.normalizeCrop({ x: 0.25, y: 0.1, w: 0.5, h: 0.6 }) }, { x: 0.25, y: 0.1, w: 0.5, h: 0.6 });
  assert.deepEqual({ ...geometry.normalizeCrop({ x: 0.99, y: -1, w: 0, h: 2 }) }, { x: 0.95, y: 0, w: 0.05, h: 1 });
  assert.deepEqual({ ...geometry.normalizeCrop(null) }, { x: 0, y: 0, w: 1, h: 1 });
});

test('selection bounds handle paths, negative dimensions, and rectangle intersection', () => {
  assert.deepEqual({ ...geometry.objectBounds({ type: 'path', points: [{ x: 9, y: 7 }, { x: -2, y: 14 }] }) }, { x: -2, y: 7, w: 11, h: 7 });
  assert.deepEqual({ ...geometry.objectBounds({ x: 10, y: 12, w: -5, h: -4 }) }, { x: 5, y: 8, w: 5, h: 4 });
  assert.equal(geometry.intersects({ x: 0, y: 0, w: 10, h: 10 }, { x: 8, y: 8, w: 5, h: 5 }), true);
  assert.equal(geometry.intersects({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 20, w: 5, h: 5 }), false);
});

test('large path bounds are calculated without spread-argument limits', () => {
  const points = Array.from({ length: 100000 }, (_, index) => ({ x: index - 50000, y: index % 13 }));
  assert.deepEqual({ ...geometry.objectBounds({ type: 'path', points }) }, { x: -50000, y: 0, w: 99999, h: 12 });
});

test('snap guides align object edges and centers, while grid snap remains available', () => {
  const options = { enabled: true, guides: true, step: 24, tolerance: 9 };
  assert.deepEqual({ ...geometry.snapObjectPosition(454, 304, 100, 100, 1000, 700, options) }, { x: 450, y: 300, guideX: 500, guideY: 350 });
  assert.equal(geometry.snapAxis(50, 0, 1000, options).position, 48);
  assert.equal(geometry.snapAxis(50, 0, 1000, { ...options, enabled: false }).position, 50);
});
