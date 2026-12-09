const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

test('editor shell recognizes compound editor name rows including Drawings', () => {
  assert.ok(app.includes('body.matchAll(/<div class="([^"]*)">/g)'));
  assert.ok(app.includes('(?:^|\\s)(?:editor-name-row|pro-sheet-head|drawing-name-row)(?:\\s|$)'));
  assert.match(app, /editorActions\}\s*<button type="button" class="icon-button editor-inline-close" data-action="close-modal"/);
});

test('drawing shell forwards its explicit save and editable export actions', () => {
  assert.match(app, /data-action="drawing-export:nexus"/);
  assert.match(app, /data-action="drawing-save"/);
  assert.match(app, /const editorActions=String\(footer\|\|''\)\.replace/);
});
