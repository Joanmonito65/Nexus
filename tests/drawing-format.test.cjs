const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'drawing-format.js'), 'utf8');
const appSource = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const indexSource = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const makeFormat = () => {
  const window = {};
  vm.runInNewContext(source, vm.createContext({ window, atob }), { filename: 'drawing-format.js' });
  let next = 0;
  return text => window.NEXUSDrawingFormat.importText(text, () => `new-${++next}`);
};

const drawingFile = drawing => JSON.stringify({ format: 'nexus-drawing', version: 1, drawing });

test('editable drawing import preserves content while assigning fresh safe IDs', () => {
  const importText = makeFormat();
  const imported = importText(drawingFile({
    id: 'original-drawing', name: 'Flow map', canvas: { width: 1200, height: 800, background: 'transparent', grid: true },
    activeLayerId: 'layer-old', palette: ['#123456'], tags: ['ideas'],
    layers: [{ id: 'layer-old', name: 'Ideas', visible: true, locked: false, objects: [
      { id: 'shape-old', type: 'rect', x: 25, y: 40, w: 200, h: 80, stroke: '#336699', fill: '#ddeeff', strokeWidth: 3, opacity: 0.8, text: 'Plan' },
      { id: 'text-old', type: 'text', x: 40, y: 160, w: 260, h: 70, text: 'Next step', fontFamily: 'Arial', fontSize: 28, align: 'center' },
      { id: 'path-old', type: 'path', points: [{ x: 5, y: 6 }, { x: 12, y: 18 }], stroke: '#123456' }
    ] }]
  }));

  assert.equal(imported.type, 'drawing');
  assert.equal(imported.name, 'Flow map');
  assert.equal(imported.canvas.width, 1200);
  assert.equal(imported.layers[0].name, 'Ideas');
  assert.equal(imported.activeLayerId, imported.layers[0].id);
  assert.equal(imported.layers[0].objects[0].text, 'Plan');
  assert.notEqual(imported.layers[0].id, 'layer-old');
  assert.ok(imported.layers[0].objects.every(object => !String(object.id).endsWith('-old')));
});

test('editable drawing import preserves and bounds non-destructive image crop data', () => {
  const imported = makeFormat()(drawingFile({ name: 'Cropped image', canvas: { width: 800, height: 600 }, layers: [
    { id: 'layer-image', objects: [{ type: 'image', src: 'data:image/png;base64,iVBORw0KGgo=', crop: { x: 0.2, y: 0.1, w: 0.5, h: 0.6 } }] }
  ] }));
  assert.deepEqual({ ...imported.layers[0].objects[0].crop }, { x: 0.2, y: 0.1, w: 0.5, h: 0.6 });
  const oldFile = makeFormat()(drawingFile({ name: 'Older image', canvas: { width: 800, height: 600 }, layers: [
    { id: 'layer-old-image', objects: [{ type: 'image', src: 'data:image/png;base64,iVBORw0KGgo=' }] }
  ] }));
  assert.deepEqual({ ...oldFile.layers[0].objects[0].crop }, { x: 0, y: 0, w: 1, h: 1 });
});

test('drawing import rejects malformed, unsupported, and unsafe embedded content', () => {
  const importText = makeFormat();
  assert.throws(() => importText('{'), /valid JSON/i);
  assert.throws(() => importText(JSON.stringify({ format: 'nexus-drawing', version: 9, drawing: {} })), /version 1/i);

  const duplicateLayers = { name: 'Bad', canvas: { width: 1000, height: 700 }, layers: [
    { id: 'same', objects: [] }, { id: 'same', objects: [] }
  ] };
  assert.throws(() => importText(drawingFile(duplicateLayers)), /duplicate layer IDs/i);

  const unsafeImage = { name: 'Bad image', canvas: { width: 1000, height: 700 }, layers: [
    { id: 'layer', objects: [{ type: 'image', src: 'data:image/svg+xml,<svg onload=alert(1)>' }] }
  ] };
  assert.throws(() => importText(drawingFile(unsafeImage)), /image is invalid|does not match/i);
});

test('drawing import clamps hostile geometry and rejects excessive canvas or object data', () => {
  const importText = makeFormat();
  const imported = importText(drawingFile({ name: 'Bounded', canvas: { width: 1000, height: 700 }, layers: [
    { id: 'layer', objects: [{ id: 'shape', type: 'rect', x: '1\" onload=alert(1)', y: 5, w: 10, h: 12, stroke: '#fff\" onload=alert(1)' }] }
  ] }));
  assert.equal(imported.layers[0].objects[0].x, 0);
  assert.equal(imported.layers[0].objects[0].stroke, '#1d2433');
  assert.throws(() => importText(drawingFile({ canvas: { width: 5000, height: 700 }, layers: [{ id: 'layer', objects: [] }] })), /dimensions/i);
  assert.throws(() => importText(drawingFile({ canvas: { width: 1000, height: 700 }, layers: [{ id: 'layer', objects: Array.from({ length: 10001 }, () => ({ type: 'rect' })) }] })), /too many objects/i);
});

test('editable drawing import and export are connected to the native Drawings section', () => {
  assert.ok(indexSource.indexOf('drawing-format.js') < indexSource.indexOf('app.js'));
  assert.match(appSource, /button\('Import drawing',[^)]*'drawing-import'/);
  assert.match(appSource, /case'drawing-import': chooseDrawingImport\(\)/);
  assert.match(appSource, /drawing-export:nexus/);
  assert.match(appSource, /window\.NEXUSDrawingFormat\?\.importText/);
});

test('drawing refresh preserves editor actions and save feedback', () => {
  assert.match(appSource, /const refreshDrawingStudio=\(\)=>\{[^\n]*oldActions=\$\('\.editor-primary-actions'\)/);
  assert.match(appSource, /newStatus\.insertAdjacentHTML\('afterend',actionMarkup\)/);
});

test('rendered exports include the canvas grid but omit hidden layers, guides, and selection overlays', () => {
  assert.match(appSource, /filter\(layer=>layer\.visible!==false\)\.map\(layer=>/);
  assert.match(appSource, /const grid=c\.grid\?/);
  assert.match(appSource, /const guides=!exporting&&drawingUi\?\.guides/);
  assert.match(appSource, /const exportDrawing=async format=>[\s\S]*?const svg=drawingSvgMarkup\(drawing,true\)/);
});

test('Drawing Studio exposes pan, fit zoom, snap guides, crop, and print actions', () => {
  for (const action of ['drawing-zoom-fit', 'drawing-zoom-actual', 'drawing-pan-toggle', 'drawing-crop-reset', 'drawing-print']) {
    assert.ok(appSource.includes('data-action="' + action + '"'), action + ' should be available in the editor');
    assert.ok(appSource.includes("case'" + action + "':" ) || appSource.includes("'" + action + "'"), action + ' should have an action handler');
  }
  assert.match(appSource, /id="drawingSnap"/);
  assert.match(appSource, /id="drawingGuides"/);
  assert.match(appSource, /id="drawingCropTools"/);
  assert.match(appSource, /const printDrawingAsPdf=async/);
});
