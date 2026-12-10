const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const dialogs = fs.readFileSync(path.join(root, 'nexus-dialogs.js'), 'utf8');
const controls = fs.readFileSync(path.join(root, 'nexus-controls.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const drawingCss = fs.readFileSync(path.join(root, 'drawing-studio.css'), 'utf8');
const serviceWorker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

test('drawing text uses direct editable text boxes and safe text serialization', () => {
  assert.match(app, /class="drawing-inline-text" data-drawing-inline-text="'\+escapeHTML\(o\.id\)\+'" contenteditable="'\+\(locked\?'false':'true'\)\+'"/);
  assert.ok(app.includes("escapeHTML(text)+'</div></foreignObject>'"));
  assert.ok(app.includes("object.text=String(editor.innerText??editor.textContent??'').slice(0,8000)"));
  assert.match(app, /text\.split\(\/\\r\?\\n\/\)/);
  assert.match(app, /normalizeDrawingTextBox\(object\)/);
  assert.doesNotMatch(app, /window\.prompt\(['"]Text to place on the canvas/);
});

test('drawing text rendering receives the export mode in both editor and export paths', () => {
  const objectMarkup = app.match(/const drawingObjectMarkup=\(o,selected=false,locked=false,exporting=false\)=>\{[\s\S]*?\n  \};/);
  const svgMarkup = app.match(/const drawingSvgMarkup=\(drawing,exporting=false\)=>\{[\s\S]*?\n  \};/);
  assert.ok(objectMarkup, 'drawingObjectMarkup should explicitly receive exporting');
  assert.ok(svgMarkup, 'drawingSvgMarkup should be available to verify the complete render path');
  assert.match(app, /drawingObjectMarkup\(object,!exporting&&selectedIds\.has\(object\.id\),!!layer\.locked,exporting\)/);

  const render = vm.runInNewContext(`${objectMarkup[0]}\n${svgMarkup[0]}\ndrawingSvgMarkup`, {
    safeColor: value => value,
    escapeHTML: value => String(value),
    drawingTextObjectBounds: () => ({ x: 0, y: 0, w: 120, h: 48 }),
    drawingTextMarkup: (_object, exporting) => exporting ? '<text>export</text>' : '<foreignObject>editor</foreignObject>',
    drawingGeometry: { normalizeCrop: () => ({ x: 0, y: 0, w: 1, h: 1 }) },
    drawStarPoints: () => '',
    drawingUi: { selectedId: null, selectedIds: [], guides: false, marquee: null }
  });
  const drawing = {
    canvas: { width: 300, height: 200, background: 'transparent', grid: false },
    layers: [{ id: 'layer', visible: true, locked: false, objects: [{ id: 'regression-text', type: 'text', text: 'hello', x: 0, y: 0, w: 120, h: 48 }] }]
  };
  assert.match(render(drawing, false), /<foreignObject>editor<\/foreignObject>/);
  assert.match(render(drawing, true), /<text>export<\/text>/);
  assert.doesNotMatch(render(drawing, true), /foreignObject/);
});

test('drawing text gets the presentation-style contextual formatting controls', () => {
  for (const control of ['drawing-format-bold', 'drawing-format-italic', 'drawing-format-underline', 'drawing-align-cycle', 'drawingTextMoreMenu']) {
    assert.ok(app.includes(control), `${control} should be present and wired`);
  }
  assert.match(app, /data-font-picker="true"/);
  assert.match(app, /drawingTextMoreMenu[\s\S]*?Align left[\s\S]*?Align center[\s\S]*?Align right/);
  assert.match(app, /o\.bold\?\s*'700'/);
  assert.match(app, /o\.italic\?\s*'italic'/);
  assert.match(app, /o\.underline\?\s*'underline'/);
  assert.match(drawingCss, /\.drawing-inline-text:focus/);
});

test('placing text focuses the newly created canvas textbox', () => {
  assert.match(app, /const editor=\$\$\('\[data-drawing-inline-text\]'\)\.find\(node=>node\.dataset\.drawingInlineText===drawingUi\.selectedId\);editor\?\.focus\(\{preventScroll:true\}\)/);
  assert.doesNotMatch(app, /data-drawing-inline-text=\+drawingUi\.selectedId\+/);
});

test('drawing exposes pixel-resolution presets and a shared brush-width control', () => {
  for (const preset of ['1280x720', '1920x1080', '2560x1440', '3840x2160', '1080x1080', '2480x3508']) assert.ok(app.includes(preset));
  assert.match(app, /id="drawingResolution" aria-label="Canvas resolution"/);
  assert.match(app, /id="drawingSize" type="range" min="1" max="48"/);
  assert.match(app, /id="drawingSizeValue"/);
  assert.match(app, /event\.target\.id==='drawingResolution'/);
  assert.match(serviceWorker, /'\.\/drawing-geometry\.js'/);
});

test('eraser cuts freehand paths into editable remaining fragments', () => {
  assert.match(app, /drawingGeometry\.erasePolyline\(object\.points,start,end,radius\)/);
  assert.match(app, /fragments\.forEach\(\(points,index\)=>next\.push\(\{\.\.\.object,id:index===0\?object\.id:uid\(\),points\}\)\)/);
  assert.match(app, /eraseDrawingSegment\(current,active\.previous,p,Math\.max\(\.5,drawingUi\.size\/2\)\)/);
});

test('all app-owned prompts and confirmations use NEXUS dialogs', () => {
  for (const source of [app, controls]) {
    assert.doesNotMatch(source, /window\.(?:prompt|confirm|alert)\s*\(/);
  }
  assert.match(dialogs, /role', 'dialog'/);
  assert.match(dialogs, /aria-modal', 'true'/);
  assert.match(dialogs, /event\.key === 'Escape'/);
  assert.match(dialogs, /field\.value/);
  assert.match(html, /nexus-dialogs\.js/);
  assert.match(serviceWorker, /'\.\/nexus-dialogs\.js'/);
});

test('drawing includes NEXUS-owned context actions and power-user keyboard controls', () => {
  assert.match(app, /data-editor-context-action="drawing:select-all"/);
  assert.match(app, /data-editor-context-action="drawing:duplicate"/);
  assert.match(app, /data-editor-context-action="drawing:delete"/);
  assert.match(app, /toolKeys=\{v:'select',b:'pencil',p:'pen',m:'marker',e:'eraser',t:'text',r:'rect',o:'ellipse',l:'line'\}/);
  assert.match(app, /event\.shiftKey\?10:1/);
  assert.match(app, /#app,#modalRoot,#drawerRoot,#nexusDialogHost/);
});
