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

test('eraser removes only the crossed portion of a freehand stroke', () => {
  const path = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
  const fragments = geometry.erasePolyline(path, { x: 50, y: -20 }, { x: 50, y: 20 }, 5);
  assert.equal(fragments.length, 2);
  assert.equal(fragments[0][0].x, 0);
  assert.equal(fragments[1].at(-1).x, 100);
  assert.ok(fragments[0].at(-1).x < 50);
  assert.ok(fragments[1][0].x > 50);
  assert.equal(geometry.erasePolyline(path, { x: 0, y: 30 }, { x: 100, y: 30 }, 5), null, 'a miss leaves the original stroke untouched');
  assert.equal(path.length, 2, 'erase operations do not mutate the original point list');
});

test('eraser handles dots, repeated points, and fully erased paths', () => {
  assert.equal(geometry.erasePolyline([{ x: 5, y: 5 }], { x: 5, y: 5 }, { x: 5, y: 5 }, 2).length, 0);
  const retainedDot = geometry.erasePolyline([{ x: 5, y: 5 }], { x: 50, y: 50 }, { x: 50, y: 50 }, 2);
  assert.equal(retainedDot, null);
  assert.equal(geometry.erasePolyline([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }], { x: 0, y: 0 }, { x: 10, y: 0 }, 20).length, 0);
});


test('default drawing strokes contrast with dark, light, and RGB canvas backgrounds', () => {
  assert.equal(geometry.defaultStrokeForBackground('#14171d'), '#f5f7ff');
  assert.equal(geometry.defaultStrokeForBackground('#ffffff'), '#1d2433');
  assert.equal(geometry.defaultStrokeForBackground('rgb(28, 32, 40)'), '#f5f7ff');
  assert.equal(geometry.defaultStrokeForBackground('rgb(245, 246, 248)'), '#1d2433');
  assert.equal(geometry.defaultStrokeForBackground('unknown'), '#1d2433');
});
