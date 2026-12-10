const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const styles = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');

test('editor shell recognizes compound editor name rows including Drawings', () => {
  assert.ok(app.includes('body.matchAll(/<div class="([^"]*)">/g)'));
  assert.ok(app.includes('(?:^|\\s)(?:editor-name-row|pro-sheet-head|drawing-name-row)(?:\\s|$)'));
  assert.match(app, /class="button button-quiet editor-inline-close" data-action="close-modal">\$\{icon\('x'\)\}<span>Close editor<\/span><\/button>/);
});

test('drawing shell forwards its explicit save and editable export actions', () => {
  assert.match(app, /data-action="drawing-export:nexus"/);
  assert.match(app, /data-action="drawing-save"/);
  assert.match(app, /const editorActions=String\(footer\|\|''\)\.replace/);
});


test('Close button has a readable label and a full-size hit target', () => {
  assert.match(app, /class=\"button button-quiet editor-inline-close\"[^>]*>\$\{icon\('x'\)\}\<span>Close editor<\/span>/);
  assert.match(styles, /\.editor-inline-close\{min-width:96px;min-height:36px;gap:6px;padding:0 12px;border-radius:8px\}/);
  assert.doesNotMatch(app, /editor-inline-close[^>]*title=/);
  assert.doesNotMatch(app, /editor-inline-close[^>]*aria-label=/);
});
