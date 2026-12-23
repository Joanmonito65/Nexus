const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'drawing-format.js'), 'utf8');
const appSource = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8').replace(/\r\n/g, '\n');
const drawingCssSource = fs.readFileSync(path.join(__dirname, '..', 'drawing-studio.css'), 'utf8');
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
      { id: 'text-old', type: 'text', x: 40, y: 160, w: 260, h: 70, text: 'Next step', textLayout: 'box', fontFamily: 'Arial', fontSize: 28, align: 'center', bold: true, italic: true, underline: true },
      { id: 'path-old', type: 'path', points: [{ x: 5, y: 6 }, { x: 12, y: 18 }], stroke: '#123456' }
    ] }]
  }));

  assert.equal(imported.type, 'drawing');
  assert.equal(imported.name, 'Flow map');
  assert.equal(imported.canvas.width, 1200);
  assert.equal(imported.layers[0].name, 'Ideas');
  assert.equal(imported.activeLayerId, imported.layers[0].id);
  assert.equal(imported.layers[0].objects[0].text, 'Plan');
  assert.deepEqual({
    textLayout: imported.layers[0].objects[1].textLayout,
    bold: imported.layers[0].objects[1].bold,
    italic: imported.layers[0].objects[1].italic,
    underline: imported.layers[0].objects[1].underline
  }, { textLayout: 'box', bold: true, italic: true, underline: true });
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


test('drawing tool changes update the active mode in place', () => {
  assert.match(appSource, /const setDrawingTool=\(value\)=>\{[\s\S]*?canvas\.dataset\.drawingTool=tool;\};/);
  assert.match(appSource, /if\(event\.target\.id==='drawingTool'\)\{setDrawingTool\(event\.target\.value\);return;\}/);
  assert.match(appSource, /toolSelect\?\.addEventListener\('input',\(\)=>setDrawingTool\(toolSelect\.value\)\);toolSelect\?\.addEventListener\('change',\(\)=>setDrawingTool\(toolSelect\.value\)\)/);
  assert.match(appSource, /if\(select\.id==='drawingTool'\)setDrawingTool\(select\.value\)/);
  assert.match(appSource, /const activeDrawingTool=\(\)=>\{const selected=\$\('#drawingTool'\)\?\.value[\s\S]*?return tool;\};/);
  assert.match(appSource, /tool=activeDrawingTool\(\)/);
  assert.match(appSource, /search\.placeholder=select\.id==='drawingTool'\?'Search drawing tools…'/);
  assert.match(appSource, /search\.addEventListener\('input',paintOptions\)/);
  assert.match(appSource, /option\.textContent} \$\{option\.value}/);
  assert.match(appSource, /stroke:drawingGeometry\.defaultStrokeForBackground\(/);
  assert.match(appSource, /<select id="drawingTool" aria-label="Drawing tool"/);
  assert.match(appSource, /id="drawingCanvas" data-drawing-tool="\$\{escapeHTML\(drawingUi\.tool\)\}"/);
  assert.match(drawingCssSource, /#drawingCanvas\[data-drawing-tool="pencil"\][^{]*\{cursor:crosshair\}/);
});

test('a pencil tap renders a visible mark instead of an empty move-only path', () => {
  assert.match(appSource, /points\.length===1\?'<circle cx="'\+points\[0\]\.x\+'" cy="'\+points\[0\]\.y\+'" r="'\+\(width\/2\)\+'" fill="'\+stroke\+'"\/>/);
});

test('locked drawing layers explain why a drawing tool cannot edit', () => {
  assert.match(appSource, /if\(tool!=='select'&&layer\.locked\)\{setStatus\('The active layer is locked\. Unlock it to edit\.'\);return;\}/);
});

test('drawing gallery previews tolerate malformed legacy records without mutating them', () => {
  const match = appSource.match(/const drawingGalleryPreview = drawing => \{[\s\S]*?\n  \};\n  const renderDrawingsPage=/);
  assert.ok(match, 'gallery preview renderer should be present');
  const declaration = match[0].replace(/\n  const renderDrawingsPage=$/, '');
  const renderedDrawings = [];
  const preview = vm.runInNewContext(`${declaration}; drawingGalleryPreview;`, {
    drawingGeometry: { normalizeCrop: crop => crop || { x: 0, y: 0, w: 1, h: 1 } },
    safeColor: value => /^#[0-9a-f]{6}$/i.test(String(value || '')) ? String(value) : '#4c68ed',
    isDrawingFontFamily: value => value === 'system-ui',
    drawingSvgMarkup: drawing => { renderedDrawings.push(drawing); return '<svg class="drawing-preview"></svg>'; },
    console
  });

  assert.equal(preview({ layers: null }), '<span>Preview unavailable</span>');
  const malformed = { layers: [null, { objects: [null, { type: 'unknown' }, { type: 'rect', x: '12', y: 18, w: 30, h: 20, stroke: '#123456' }] }] };
  const original = JSON.stringify(malformed);
  assert.match(preview(malformed), /<svg/);
  assert.equal(JSON.stringify(malformed), original, 'preview rendering must not modify stored drawing records');
  assert.equal(renderedDrawings.length, 1);
  assert.deepEqual(Array.from(renderedDrawings[0].layers[0].objects, object => object.type), ['rect']);
  assert.equal(renderedDrawings[0].layers[0].objects[0].x, 12);
  assert.equal(preview({ layers: [{ objects: [null, { type: 'unknown' }] }] }), '<span>Preview unavailable</span>');
});

test('Drawings navigation is connected and page rendering failures stay visible', () => {
  assert.match(indexSource, /data-nav="drawings"/);
  assert.match(appSource, /drawings:\s*\(\)\s*=>\s*renderDrawingsPage\(\)/);
  assert.match(appSource, /const liveItems = \(type, includeTrash = false\) => state\.items\.filter\(x=>x&&typeof x==='object'/);
  assert.match(appSource, /try\{content\.innerHTML=\(views\[state\.section\]\|\|views\.home\)\(\);\}catch\(error\)/);
  assert.match(appSource, /NEXUS failed to render the \$\{state\.section\} section/);
});
