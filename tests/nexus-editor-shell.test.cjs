const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const styles = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');

test('editor shell mounts actions on all supported name rows', () => {
  assert.match(app, /querySelector\('\.editor-name-row,\.pro-sheet-head,\.drawing-name-row'\)/);
  assert.match(app, /if\(row\)row\.append\(actions\);else host\?\.prepend\(actions\)/);
  assert.match(app, /class="button button-quiet editor-inline-close" data-action="close-modal"/);
});

test('editor disclosure and tab handlers are scoped to editor controls', () => {
  assert.match(app, /\['doc-more','presentation-more','presentation-more-2','presentation-more-3'\]/);
  assert.match(app, /menu\.classList\.toggle\('hidden',!opening\)/);
  assert.match(app, /target\.setRangeText\('\\t',target\.selectionStart,target\.selectionEnd,'end'\)/);
  assert.match(styles, /\.editor-modal \.presentation-progressive-menu\.hidden/);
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
