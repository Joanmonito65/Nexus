const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const window = {};
const moduleShim = { exports: {} };
const source = fs.readFileSync(path.join(__dirname, '..', 'nexus-presentation-format.js'), 'utf8');
const appSource = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const indexSource = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
vm.runInNewContext(source, { window, module: moduleShim, Set, String, Array, Object, Error });
const format = moduleShim.exports;

test('current editor export is flat version 2 and retains editable presentation fields', () => {
  const presentation = {
    id: 'record-7', name: 'Quarterly plan', theme: 'nexus', themeMode: 'follow',
    fontFamily: 'editorial', width: 1280, height: 720,
    slides: [{ title: 'Plan', body: 'Milestone', objects: [{ id: 'box-1', text: 'Editable' }] }]
  };
  const archive = format.createArchive(presentation);
  assert.equal(archive.format, 'nexus-presentation');
  assert.equal(archive.version, 2);
  assert.equal(archive.slides[0].objects[0].text, 'Editable');
  assert.deepEqual(format.readArchive(archive).slides, archive.slides);
});

test('legacy Drive version 1 wrapper remains importable', () => {
  const archive = {
    format: 'nexus-presentation', version: 1,
    presentation: { id: 'old-id', name: 'Legacy deck', width: 1024, height: 768, slides: [{ title: 'Old slide', body: 'Kept' }] }
  };
  const decoded = format.readArchive(archive);
  assert.equal(decoded.name, 'Legacy deck');
  assert.equal(decoded.width, 1024);
  assert.equal(decoded.slides[0].body, 'Kept');
});

test('unsupported, empty, and oversized slide sets fail with useful errors', () => {
  assert.throws(() => format.readArchive({ format: 'other', version: 1, slides: [{}] }), /supported NEXUS presentation/);
  assert.throws(() => format.readArchive({ format: 'nexus-presentation', version: 2, slides: [] }), /between 1 and 500/);
  assert.throws(() => format.createArchive({ slides: Array(501).fill({}) }), /between 1 and 500/);
});

test('editor and Drive export paths share the editable format and the app loads it first', () => {
  assert.ok(indexSource.indexOf('nexus-presentation-format.js') < indexSource.indexOf('app.js'));
  assert.ok(appSource.includes('window.NEXUSPresentationFormat.readArchive(data)'));
  assert.ok(appSource.includes('window.NEXUSPresentationFormat.createArchive(p)'));
  assert.ok(appSource.includes("if(x)await exportDriveItem(x);break;"));
  assert.ok(appSource.includes("'Export editable NEXUS JSON'"));
});
